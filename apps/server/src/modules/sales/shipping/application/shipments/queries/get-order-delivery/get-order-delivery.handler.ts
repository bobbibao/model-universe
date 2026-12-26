import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { NotFoundError } from '#common/domain/errors.js';
import { OrdersFacade } from '../../../../../orders/index.js';
import {
  type IPackagePlanRepository,
  PACKAGE_PLAN_REPOSITORY,
} from '../../../packing/ports/package-plan.repository.interface.js';
import { type IShipmentRepository, SHIPMENT_REPOSITORY } from '../../ports/shipment.repository.interface.js';
import { type IOrderDeliveryView, toShipmentView } from '../shipment.view.js';
import { GetOrderDeliveryQuery } from './get-order-delivery.query.js';

@QueryHandler(GetOrderDeliveryQuery)
export class GetOrderDeliveryHandler implements IQueryHandler<GetOrderDeliveryQuery> {
  constructor(
    @Inject(SHIPMENT_REPOSITORY) private readonly shipments: IShipmentRepository,
    @Inject(PACKAGE_PLAN_REPOSITORY) private readonly plans: IPackagePlanRepository,
    private readonly orders: OrdersFacade,
  ) {}

  async execute({ orderId }: GetOrderDeliveryQuery): Promise<IOrderDeliveryView> {
    if (!(await this.orders.find(orderId))) throw new NotFoundError('The requested record was not found.');
    const [shipments, [plan]] = await Promise.all([this.shipments.listOfOrder(orderId), this.plans.list(orderId)]);
    const events = await this.shipments.listEvents(shipments.map(({ props }) => props.id));
    const now = new Date();
    return {
      shipments: shipments.toReversed().map((shipment) =>
        toShipmentView(
          { props: shipment.props, isUnanswered: shipment.isUnanswered(now) },
          events.filter(({ shipmentId }) => shipmentId === shipment.props.id),
        ),
      ),
      plan: plan ?? null,
    };
  }
}
