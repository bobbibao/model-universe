import { Inject, Injectable, Logger } from '@nestjs/common';
import { isTwoLevelAddress } from '@mu/domain';
import { EVENT_PUBLISHER, type IEventPublisher } from '#common/application/events/event-publisher.interface.js';
import { type ITransaction, type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { ConflictError, NotFoundError, UnavailableError } from '#common/domain/errors.js';
import { waybillBookedEvent, waybillFailedEvent } from '#events/shipping.events.js';
import { ProductsFacade } from '../../../../../catalog/products/index.js';
import { type IOrder, type IOrderDelivery, OrdersFacade } from '../../../../orders/index.js';
import { estimatedFeeVnd, type ICarrierQuote } from '../../../domain/quotes/carrier-quote.js';
import type { IShippingOrigin } from '../../../domain/settings/delivery-setup.js';
import type { IPackagePlan, IParcel } from '../../../domain/packing/package-plan.js';
import { parcelShare } from '../../../domain/quotes/parcel-money.js';
import {
  GONE_STATUSES,
  type IBooking,
  isLeftBehind,
  type IShipmentRecipient,
  type Shipment,
} from '../../../domain/shipments/shipment.entity.js';
import {
  billedWeightGram,
  goodsValueVnd,
  requireParcel,
  shippingRefusal,
} from '../../../domain/quotes/shipping.policy.js';
import { CARRIER_GATEWAY, type ICarrierGateway, type IWaybillRequest } from '../ports/carrier-gateway.interface.js';
import { DELIVERY_SETTINGS, type IDeliverySettings } from '../../settings/ports/delivery-settings.interface.js';
import { type IShipmentRepository, SHIPMENT_REPOSITORY } from '../ports/shipment.repository.interface.js';
import { type IShippingOptions, SHIPPING_OPTIONS } from '../../settings/ports/shipping-options.interface.js';
import { PackagePlans, quoteOf } from '../../packing/services/package.plans.js';
import { type MeasuredPackage, WaybillQuoter } from '../../quotes/services/waybill.quoter.js';

export interface IBookingWish {
  readonly orderId: number;
  readonly parcelIndex: number;
  /** The same key never makes two waybills. */
  readonly requestKey: string;
  /** `null`: the server, for an order staff confirmed before. */
  readonly staffUserId: number | null;
  /** `null`: the carrier the customer paid for. */
  readonly carrierId: number | null;
  readonly measured: MeasuredPackage | null;
}

interface IReserved {
  readonly shipment: Shipment;
  readonly request: IWaybillRequest;
}

const PLAIN_NOTE = 'Hàng dễ vỡ, xin nhẹ tay.';

/**
 * Gets one parcel its waybill. The waybill is reserved in the database before the carrier is asked, outside any
 * transaction, so that two people can never book the same parcel and a lost answer never leads to a second courier.
 */
@Injectable()
export class WaybillBooker {
  private readonly logger = new Logger(WaybillBooker.name);

  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(SHIPMENT_REPOSITORY) private readonly shipments: IShipmentRepository,
    @Inject(CARRIER_GATEWAY) private readonly carriers: ICarrierGateway,
    @Inject(DELIVERY_SETTINGS) private readonly settings: IDeliverySettings,
    @Inject(SHIPPING_OPTIONS) private readonly options: IShippingOptions,
    @Inject(EVENT_PUBLISHER) private readonly events: IEventPublisher,
    private readonly orders: OrdersFacade,
    private readonly products: ProductsFacade,
    private readonly plans: PackagePlans,
    private readonly quoter: WaybillQuoter,
  ) {}

  async book(wish: IBookingWish): Promise<void> {
    const origin = await this.settings.findOrigin();
    if (!origin && this.carriers.mode === 'live')
      throw new ConflictError('Choose the pickup warehouse first.', { reason: 'SHIPPING_ORIGIN_MISSING' });
    const quoted = await this.quoteWish(wish);
    const reserved = await this.unitOfWork.run((transaction) => this.reserve(wish, origin, quoted, transaction));
    if (!reserved) return;
    const { shipment, request } = reserved;
    let booking;
    try {
      booking = await this.carriers.book(request);
    } catch (error) {
      await this.fail(shipment, error);
      throw error instanceof ConflictError
        ? error
        : new UnavailableError('The carrier did not say whether it made the waybill. Look it up there first.', {
            reason: 'WAYBILL_UNANSWERED',
            cause: error,
          });
    }
    try {
      await this.record(shipment.props.id, booking);
    } catch (error) {
      // The parcel shows as without an answer; with this code staff find it at the carrier.
      this.logger.error(`Waybill ${booking.trackingNumber} of ${shipment.props.shopCode} was made but not saved.`);
      throw error;
    }
  }

  private async record(shipmentId: number, booking: IBooking): Promise<void> {
    await this.unitOfWork.run(async (transaction) => {
      const shipment = await this.shipments.lock(shipmentId, transaction);
      if (!shipment) throw new Error('The reserved waybill is gone.');
      shipment.book(booking);
      await this.shipments.save(shipment, transaction);
      const { mode, orderId, createdByUserId, carrierId, carrierName } = shipment.props;
      const entry = {
        eventId: `created:${shipmentId}`,
        status: 'AWAITING_PICKUP',
        isApplied: true,
        reason: null,
        carrierStatus: booking.carrierStatus,
        actorUserId: createdByUserId,
        details: { mode, automatic: createdByUserId === null, carrierId, carrierName },
      } as const;
      await this.shipments.addEvent(shipmentId, entry, transaction);
      await this.events.publish([waybillBookedEvent.of({ orderId, shipmentId })], { transaction });
    });
  }

  /** Everything is checked again under the lock on the order. `null`: this request was handled before. */
  private async reserve(
    wish: IBookingWish,
    origin: IShippingOrigin | null,
    quoted: ICarrierQuote | null,
    transaction: ITransaction,
  ): Promise<IReserved | null> {
    const { orderId, parcelIndex, requestKey, staffUserId, measured } = wish;
    const order = (await this.orders.lock([orderId], transaction)).get(orderId);
    if (!order) throw new NotFoundError('The requested record was not found.');
    const earlier = await this.shipments.findByRequestKey(requestKey, transaction);
    if (earlier?.props.orderId === orderId) return null;
    if (earlier) throw new ConflictError('This request belongs to another order.', { reason: 'REQUEST_KEY_REUSED' });
    const waybills = (await this.shipments.listOfOrder(orderId, transaction)).map(({ props }) => props);
    const refusal = shippingRefusal(order, isLeftBehind(waybills, parcelIndex));
    if (refusal) throw refusal;
    if (staffUserId !== null) await this.orders.confirm(orderId, staffUserId, transaction);
    await this.requireReleased(order, transaction);

    const delivery = await this.requireDelivery(orderId, transaction);
    const stored = await this.plans.current(order, transaction);
    const plan = stored?.plan ?? null;
    const parcel = requireParcel(plan, parcelIndex, measured !== null);
    const active = waybills.filter(({ status }) => !GONE_STATUSES.includes(status));
    if (active.some((waybill) => waybill.parcelIndex === parcelIndex))
      throw new ConflictError('This parcel has a waybill already.', { reason: 'WAYBILL_EXISTS' });

    const outstandingVnd = Math.max(0, order.totalVnd - order.prepaidVnd);
    const goods = { outstandingVnd, goodsValueVnd: goodsValueVnd(order) };
    const { codAmountVnd, declaredValueVnd } = parcelShare(plan, parcelIndex, goods, active);
    if (codAmountVnd > this.options.codLimitVnd)
      throw new ConflictError(`A courier collects at most ${this.options.codLimitVnd} VND: record a top-up first.`, {
        reason: 'COD_LIMIT',
      });

    const parcelCount = plan?.parcels.length ?? 1;
    const box = { ...(measured ?? toPackage(parcel, parcelCount)), declaredValueVnd };
    const carrier = quoted ?? plannedCarrier(delivery, plan);
    const base = parcelCount > 1 ? `MU${orderId}-K${parcelIndex}` : `MU${orderId}`;
    const earlierWaybills = waybills.filter((waybill) => waybill.parcelIndex === parcelIndex).length;
    const shopCode = earlierWaybills > 0 ? `${base}-${earlierWaybills + 1}` : base;
    const recipient = toRecipient(order, delivery);
    const id = await this.shipments.add(
      {
        orderId,
        createdByUserId: staffUserId,
        requestKey,
        mode: this.carriers.mode,
        shopCode,
        parcelIndex,
        parcelCount,
        packagePlanId: stored?.id ?? null,
        carrierId: carrier?.carrierId ?? null,
        carrierName: carrier?.carrierName ?? null,
        recipient,
        package: box,
        codAmountVnd,
      },
      transaction,
    );
    const shipment = await this.shipments.lock(id, transaction);
    if (!shipment) throw new Error('The reserved waybill is gone.');
    const weightGram = parcel && !measured ? parcel.billableWeightGram : billedWeightGram(box);
    return {
      shipment,
      request: {
        requestKey,
        warehouseCode: origin?.warehouseCode ?? null,
        viewConfig: origin?.viewConfig ?? '1',
        carrierId: carrier?.carrierId ?? null,
        carrierName: carrier?.carrierName ?? null,
        recipient,
        isTwoLevel: isTwoLevelAddress({ communeCode: recipient.communeCode ?? '' }),
        codAmountVnd,
        declaredValueVnd,
        weightGram,
        expectedFeeVnd: quoted?.feeVnd ?? parcel?.feeVnd ?? carrier?.feeVnd ?? estimatedFeeVnd(weightGram),
        shopCode,
        note: [recipient.note, box.fragile ? PLAIN_NOTE : null, box.note].filter(Boolean).join(' '),
        products: productsIn(order, parcel),
      },
    };
  }

  /** A carrier the customer did not pay for, or an order without one, is priced now. */
  private async quoteWish({ orderId, parcelIndex, carrierId, measured }: IBookingWish): Promise<ICarrierQuote | null> {
    if (!this.carriers.isEnabled) return null;
    const delivery = await this.requireDelivery(orderId);
    const planned = plannedCarrier(delivery, await this.plans.peek(orderId, delivery));
    if (planned && (carrierId === null || carrierId === planned.carrierId)) return null;
    const offered = await this.quoter.quote(orderId, parcelIndex, measured);
    const chosen = carrierId === null ? offered[0] : offered.find((option) => option.carrierId === carrierId);
    if (!chosen)
      throw new ConflictError('This carrier does not deliver to the address now.', { reason: 'CARRIER_UNAVAILABLE' });
    return chosen;
  }

  private async fail(shipment: Shipment, error: unknown): Promise<void> {
    const { id, orderId, parcelIndex, requestKey } = shipment.props;
    const isUnanswered = !(error instanceof ConflictError);
    const reason = error instanceof Error ? error.message : String(error);
    await this.unitOfWork.run(async (transaction) => {
      if (isUnanswered) {
        shipment.leaveUnanswered(reason);
        await this.shipments.save(shipment, transaction);
      } else await this.shipments.remove(id, transaction);
      const failed = waybillFailedEvent.of({ orderId, parcelIndex, requestKey, reason, isUnanswered });
      await this.events.publish([failed], { transaction });
    });
  }

  private async requireDelivery(orderId: number, transaction?: ITransaction): Promise<IOrderDelivery> {
    const delivery = await this.orders.findDelivery(orderId, transaction);
    if (!delivery) throw new NotFoundError('The requested record was not found.');
    return delivery;
  }

  private async requireReleased({ lines }: IOrder, transaction: ITransaction): Promise<void> {
    const productIds = lines.map(({ productId }) => productId);
    const items = await this.products.findSaleItems(productIds, transaction);
    if ([...items.values()].some(({ isSetAside }) => isSetAside))
      throw new ConflictError('A product of this order is set aside: settle that before it ships.', {
        reason: 'STOCK_HELD',
      });
  }
}

const toPackage = (parcel: IParcel | null, parcelCount: number): MeasuredPackage => {
  if (!parcel) throw new Error('A parcel or a measured package is needed.');
  const [lengthCm, widthCm, heightCm] = parcel.outerCm;
  const note =
    parcelCount > 1 ? `Kiện ${parcel.index}/${parcelCount} · thùng ${parcel.cartonCode}` : `Thùng ${parcel.cartonCode}`;
  return { weightGram: parcel.actualWeightGram, lengthCm, widthCm, heightCm, fragile: true, note };
};

/** The one checkout chose; a new plan may have moved to another one. */
const plannedCarrier = (
  delivery: IOrderDelivery,
  plan: IPackagePlan | null,
): (Pick<ICarrierQuote, 'carrierId'> & Partial<ICarrierQuote>) | null => {
  const { carrier = null, options = [] } = quoteOf(delivery);
  const carrierId = plan?.carrierId ?? null;
  if (carrierId === null || carrier?.carrierId === carrierId) return carrier;
  return options.find((option) => option.carrierId === carrierId) ?? { carrierId };
};

const toRecipient = (order: IOrder, delivery: IOrderDelivery): IShipmentRecipient => {
  const { address, ward, district, city, provinceCode, districtCode, communeCode, note } = delivery;
  const isTwoLevel = isTwoLevelAddress({ communeCode: communeCode ?? '' });
  if (!order.recipientName || !order.phone || !address || !city || !ward || (!isTwoLevel && !district))
    throw new ConflictError('The name, phone, ward, district and province of the recipient are needed.', {
      reason: 'ADDRESS_INCOMPLETE',
    });
  return {
    name: order.recipientName,
    phone: order.phone,
    address,
    ward,
    district,
    city,
    provinceCode,
    districtCode,
    communeCode,
    note,
  };
};

const productsIn = ({ lines }: IOrder, parcel: IParcel | null): IWaybillRequest['products'] =>
  lines.flatMap(({ id, productId, productName, unitPriceVnd, quantity }) => {
    const packed = parcel ? parcel.items.find(({ orderItemId }) => orderItemId === id)?.quantity : quantity;
    return packed ? [{ sku: String(productId), name: productName, priceVnd: unitPriceVnd, quantity: packed }] : [];
  });
