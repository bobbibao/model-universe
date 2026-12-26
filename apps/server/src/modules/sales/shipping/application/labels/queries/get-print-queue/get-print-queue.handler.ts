import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { transferMemo } from '@mu/domain';
import { addDays, businessTime } from '#common/domain/business-day.js';
import { type ICourierOrder, OrdersFacade } from '../../../../../orders/index.js';
import {
  type IPackagePlanRepository,
  PACKAGE_PLAN_REPOSITORY,
} from '../../../packing/ports/package-plan.repository.interface.js';
import {
  type IShipmentRepository,
  SHIPMENT_REPOSITORY,
} from '../../../shipments/ports/shipment.repository.interface.js';
import { addressLineOf, ParcelLabels } from '../../services/parcel.labels.js';
import { GetPrintQueueQuery, type IOrderWithoutWaybill, type IPrintQueue } from './get-print-queue.query.js';

const LIMIT = 500;

@QueryHandler(GetPrintQueueQuery)
export class GetPrintQueueHandler implements IQueryHandler<GetPrintQueueQuery> {
  constructor(
    @Inject(SHIPMENT_REPOSITORY) private readonly shipments: IShipmentRepository,
    @Inject(PACKAGE_PLAN_REPOSITORY) private readonly plans: IPackagePlanRepository,
    private readonly orders: OrdersFacade,
    private readonly labels: ParcelLabels,
  ) {}

  async execute({ state, day }: GetPrintQueueQuery): Promise<IPrintQueue> {
    const made = day === null ? undefined : { from: businessTime(day), to: businessTime(addDays(day, 1)) };
    const [labels, counts, ordersWithoutWaybill] = await Promise.all([
      this.shipments.listAtShop({ state, made }, LIMIT).then((shipments) => this.labels.of(shipments)),
      this.shipments.countAtShop(),
      this.listWithoutWaybill(),
    ]);
    return { labels, ordersWithoutWaybill, counts };
  }

  private async listWithoutWaybill(): Promise<IOrderWithoutWaybill[]> {
    const [waiting, leftBehind] = await Promise.all([this.listWaiting(), this.listLeftBehind()]);
    return [...leftBehind, ...waiting];
  }

  /** The customer has a part of the order and waits for the rest. */
  private async listLeftBehind(): Promise<IOrderWithoutWaybill[]> {
    const orders = await this.orders.listOnTheirWay(LIMIT);
    const missing = await this.shipments.countLeftBehind(orders.map(({ order }) => order.id));
    return orders.flatMap((sold) => {
      const missingParcels = missing.get(sold.order.id);
      if (missingParcels === undefined) return [];
      return { ...summaryOf(sold), isPlanned: true, isOnItsWay: true, missingParcels };
    });
  }

  private async listWaiting(): Promise<IOrderWithoutWaybill[]> {
    const paid = await this.orders.listPaidForCourier(LIMIT);
    const orderIds = paid.map(({ order }) => order.id);
    const [planned, done] = await Promise.all([
      this.plans.countParcels(orderIds),
      this.shipments.countParcelsWithWaybill(orderIds),
    ]);
    return paid.flatMap((sold) => {
      const parcels = planned.get(sold.order.id) ?? 0;
      const missingParcels = Math.max(1, parcels) - (done.get(sold.order.id) ?? 0);
      if (missingParcels <= 0) return [];
      return { ...summaryOf(sold), isPlanned: parcels > 0, isOnItsWay: false, missingParcels };
    });
  }
}

const summaryOf = ({ order: { id, recipientName }, delivery }: ICourierOrder) => ({
  orderId: id,
  orderCode: transferMemo(id),
  recipientName,
  address: addressLineOf(delivery),
});
