import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { NotFoundError } from '#common/domain/errors.js';
import { OrdersFacade } from '../../../../../orders/index.js';
import { type IShipmentRepository, SHIPMENT_REPOSITORY } from '../../ports/shipment.repository.interface.js';
import { type IOwnShipmentView, toOwnShipmentView } from '../shipment.view.js';
import { GetOwnShipmentsQuery } from './get-own-shipments.query.js';

@QueryHandler(GetOwnShipmentsQuery)
export class GetOwnShipmentsHandler implements IQueryHandler<GetOwnShipmentsQuery> {
  constructor(
    @Inject(SHIPMENT_REPOSITORY) private readonly shipments: IShipmentRepository,
    private readonly orders: OrdersFacade,
  ) {}

  /** Without the waybills that were cancelled or that no carrier confirmed yet. */
  async execute({ orderId, customerUserId }: GetOwnShipmentsQuery): Promise<IOwnShipmentView[]> {
    const order = await this.orders.find(orderId);
    if (order?.customerUserId !== customerUserId) throw new NotFoundError('The requested record was not found.');
    const shipments = (await this.shipments.listOfOrder(orderId))
      .map(({ props }) => props)
      .filter(({ status, trackingNumber }) => status !== 'CANCELLED' && trackingNumber !== null);
    const events = await this.shipments.listEvents(shipments.map(({ id }) => id));
    return shipments.map((shipment) =>
      toOwnShipmentView(
        shipment,
        events.filter(({ shipmentId }) => shipmentId === shipment.id),
      ),
    );
  }
}
