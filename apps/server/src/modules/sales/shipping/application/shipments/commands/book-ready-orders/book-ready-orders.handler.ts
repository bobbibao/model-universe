import { Inject, Logger } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { LRUCache } from 'lru-cache';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { OrdersFacade } from '../../../../../orders/index.js';
import { DELIVERY_SETTINGS, type IDeliverySettings } from '../../../settings/ports/delivery-settings.interface.js';
import { type IShipmentRepository, SHIPMENT_REPOSITORY } from '../../ports/shipment.repository.interface.js';
import { PackagePlans } from '../../../packing/services/package.plans.js';
import { WaybillBooker } from '../../services/waybill.booker.js';
import { BookReadyOrdersCommand } from './book-ready-orders.command.js';

const LOOK_AT = 200;
const ORDERS_AT_ONCE = 5;
const TRY_AGAIN_MS = 10 * 60_000;

@CommandHandler(BookReadyOrdersCommand)
export class BookReadyOrdersHandler implements ICommandHandler<BookReadyOrdersCommand> {
  private readonly logger = new Logger(BookReadyOrdersHandler.name);
  /** A restart tries again at once, which does no harm: a parcel gets one waybill. */
  private readonly tried = new LRUCache<number, true>({ max: LOOK_AT, ttl: TRY_AGAIN_MS });

  constructor(
    @Inject(DELIVERY_SETTINGS) private readonly settings: IDeliverySettings,
    @Inject(SHIPMENT_REPOSITORY) private readonly shipments: IShipmentRepository,
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    private readonly orders: OrdersFacade,
    private readonly plans: PackagePlans,
    private readonly booker: WaybillBooker,
  ) {}

  async execute(): Promise<void> {
    if (!(await this.settings.findOrigin())?.autoCreate) return;
    const orderIds = await this.orders.listReadyToShip(LOOK_AT);
    const complete = await this.shipments.listFullyBooked(orderIds);
    const waiting = orderIds.filter((id) => !complete.has(id) && !this.tried.has(id));
    for (const orderId of waiting.slice(0, ORDERS_AT_ONCE)) {
      this.tried.set(orderId, true);
      await this.bookParcels(orderId);
    }
  }

  /** Staff hear of a failure through its event. */
  private async bookParcels(orderId: number): Promise<void> {
    try {
      for (const parcelIndex of await this.missingParcels(orderId))
        await this.booker.book({
          orderId,
          parcelIndex,
          requestKey: `auto:${orderId}:${parcelIndex}`,
          staffUserId: null,
          carrierId: null,
          measured: null,
        });
    } catch (error) {
      this.logger.warn('An order got no waybill by itself.', { orderId }, error);
    }
  }

  /** A parcel whose waybill was cancelled or came back is for staff. */
  private async missingParcels(orderId: number): Promise<number[]> {
    const plan = await this.unitOfWork.run(async (transaction) => {
      const order = (await this.orders.lock([orderId], transaction)).get(orderId);
      return order ? this.plans.current(order, transaction) : null;
    });
    const booked = new Set((await this.shipments.listOfOrder(orderId)).map(({ props }) => props.parcelIndex));
    return plan?.plan.parcels.map(({ index }) => index).filter((index) => !booked.has(index)) ?? [];
  }
}
