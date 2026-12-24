import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { transferMemo } from '@mu/domain';
import { addDays, businessTime } from '#common/domain/business-day.js';
import { OrdersFacade } from '../../../../orders/index.js';
import { type IPackagePlanRepository, PACKAGE_PLAN_REPOSITORY } from '../../ports/package-plan.repository.interface.js';
import { type IShipmentRepository, SHIPMENT_REPOSITORY } from '../../ports/shipment.repository.interface.js';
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
    const paid = await this.orders.listPaidForCourier(LIMIT);
    const orderIds = paid.map(({ order }) => order.id);
    const [planned, done] = await Promise.all([
      this.plans.countParcels(orderIds),
      this.shipments.countParcelsWithWaybill(orderIds),
    ]);
    return paid.flatMap(({ order: { id: orderId, recipientName }, delivery }) => {
      const parcels = planned.get(orderId) ?? 0;
      const missingParcels = Math.max(1, parcels) - (done.get(orderId) ?? 0);
      if (missingParcels <= 0) return [];
      const orderCode = transferMemo(orderId);
      return {
        orderId,
        orderCode,
        isPlanned: parcels > 0,
        missingParcels,
        recipientName,
        address: addressLineOf(delivery),
      };
    });
  }
}
