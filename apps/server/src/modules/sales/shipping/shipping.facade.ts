import { Inject, Injectable } from '@nestjs/common';
import { CommandBus } from '@nestjs/cqrs';
import type { IDeliveryAddress, IMeetingPlace, IMeetingWish } from '@mu/domain';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { ConflictError } from '#common/domain/errors.js';
import { BookReadyOrdersCommand } from './application/shipments/commands/book-ready-orders/book-ready-orders.command.js';
import { SyncShipmentsCommand } from './application/shipments/commands/sync-shipments/sync-shipments.command.js';
import { DELIVERY_SETTINGS, type IDeliverySettings } from './application/settings/delivery-settings.interface.js';
import {
  type IPackagePlanRepository,
  PACKAGE_PLAN_REPOSITORY,
} from './application/packing/package-plan.repository.interface.js';
import {
  type IShipmentRepository,
  SHIPMENT_REPOSITORY,
} from './application/shipments/shipment.repository.interface.js';
import { type ISopChecklist, type ISopSteps, SOP_CHECKLIST } from './application/settings/sop-checklist.interface.js';
import { type IShippingOptions, SHIPPING_OPTIONS } from './application/settings/shipping-options.interface.js';
import { AddressChecker } from './application/packing/address.checker.js';
import { type IPackItem, PackagePlanner } from './application/packing/package.planner.js';
import type { IShippingQuote } from './domain/carrier-quote.js';
import { assertMeetingPossible, type IMeeting, Meeting, newHandoverCode } from './domain/meeting.entity.js';
import type { IShipment } from './domain/shipment.entity.js';

export interface IParcelInfo extends Pick<
  IShipment,
  'orderId' | 'parcelIndex' | 'parcelCount' | 'carrierName' | 'trackingUrl' | 'shippingFeeVnd' | 'codAmountVnd'
> {
  /** The code to give the carrier. */
  readonly trackingCode: string | null;
  /** As it was packed; empty when staff measured the parcel themselves. */
  readonly productNames: readonly string[];
}

/** Orders keep both: staff confirm the time, and the customer shows the code. */
export interface IRequestedVisit {
  readonly meeting: IMeeting;
  readonly handoverCode: string;
}

/** What the books keep of a waybill. */
export interface IBookedWaybill extends Pick<IShipment, 'trackingNumber' | 'status'> {
  /** What the carrier quoted when the waybill was made; the invoice can differ. */
  readonly shippingFeeVnd: number;
}

/** What other modules may ask of the delivery. Most calls ask the carriers: never make them in a transaction. */
@Injectable()
export class ShippingFacade {
  constructor(
    @Inject(SHIPPING_OPTIONS) private readonly options: IShippingOptions,
    @Inject(DELIVERY_SETTINGS) private readonly settings: IDeliverySettings,
    @Inject(SHIPMENT_REPOSITORY) private readonly shipments: IShipmentRepository,
    @Inject(PACKAGE_PLAN_REPOSITORY) private readonly plans: IPackagePlanRepository,
    @Inject(SOP_CHECKLIST) private readonly checklist: ISopChecklist,
    private readonly addresses: AddressChecker,
    private readonly planner: PackagePlanner,
    private readonly commandBus: CommandBus,
  ) {}

  /** The most a courier collects. */
  get codLimitVnd(): number {
    return this.options.codLimitVnd;
  }

  /** Where the customer collects the order then; throws when the shop cannot receive them. */
  async planMeeting(wish: IMeetingWish): Promise<IMeetingPlace> {
    const showroom = await this.settings.findShowroom();
    if (!showroom)
      throw new ConflictError('The shop has not set the address where customers collect orders yet.', {
        reason: 'SHOWROOM_MISSING',
      });
    const { address, city, leadHours } = showroom;
    assertMeetingPossible(wish, leadHours, new Date());
    return { address, city, leadHours };
  }

  /** What a new order says about the visit. */
  requestMeeting(
    wish: IMeetingWish,
    place: Pick<IMeetingPlace, 'address' | 'city'>,
    customerUserId: number,
  ): IRequestedVisit {
    return {
      meeting: { ...Meeting.request(wish, place, customerUserId, new Date()).props },
      handoverCode: newHandoverCode(),
    };
  }

  /** The address with the names of the carrier's areas; throws when the carrier does not know them. */
  confirmAddress(address: IDeliveryAddress): Promise<IDeliveryAddress> {
    return this.addresses.confirm(address);
  }

  /** The cheapest carrier and way to pack these goods; throws when no carrier takes them. */
  async quote(items: readonly IPackItem[], address: IDeliveryAddress): Promise<IShippingQuote> {
    const { quote } = await this.planner.plan(items, address);
    return quote;
  }

  /** Whether these can be packed at all, and whose size is only a guess. Asks no carrier. */
  checkPackaging(items: Parameters<PackagePlanner['checkSizes']>[0]): ReturnType<PackagePlanner['checkSizes']> {
    return this.planner.checkSizes(items);
  }

  /** What to tell people about a parcel; `null` when there is no such waybill. */
  async findParcel(shipmentId: number): Promise<IParcelInfo | null> {
    const shipment = (await this.shipments.find(shipmentId))?.props;
    if (!shipment) return null;
    const { orderId, parcelIndex, parcelCount, carrierName, trackingUrl, shippingFeeVnd, codAmountVnd } = shipment;
    const plan = (await this.plans.list(orderId)).find(({ id }) => id === shipment.packagePlanId)?.plan;
    return {
      orderId,
      parcelIndex,
      parcelCount,
      carrierName,
      trackingUrl,
      shippingFeeVnd,
      codAmountVnd,
      trackingCode: shipment.carrierCode ?? shipment.trackingNumber,
      productNames: plan?.parcels.find(({ index }) => index === parcelIndex)?.items.map(({ name }) => name) ?? [],
    };
  }

  /** Every waybill an order ever had, the cancelled ones too, the oldest first. */
  async listBooked(orderId: number): Promise<IBookedWaybill[]> {
    const shipments = await this.shipments.listOfOrder(orderId);
    return shipments.map(({ props: { trackingNumber, shippingFeeVnd, status } }) => ({
      trackingNumber,
      shippingFeeVnd,
      status,
    }));
  }

  /** Extra steps of the packing and shipping instructions; answers with their ids. */
  addSopSteps(steps: ISopSteps, transaction: ITransaction): Promise<number[]> {
    return this.checklist.add(steps, transaction);
  }

  /** Answers how many were still there. */
  removeSopSteps(stepIds: readonly number[], transaction: ITransaction): Promise<number> {
    return this.checklist.remove(stepIds, transaction);
  }

  /** The minute job: waybills for the orders that are ready, when the admin wants that. */
  bookReadyOrders(): Promise<void> {
    return this.commandBus.execute(new BookReadyOrdersCommand());
  }

  /** The minute job: where the parcels are whose carrier did not call. */
  syncShipments(): Promise<void> {
    return this.commandBus.execute(new SyncShipmentsCommand());
  }
}
