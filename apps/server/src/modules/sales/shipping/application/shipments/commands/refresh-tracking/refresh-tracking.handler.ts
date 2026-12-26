import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { NotFoundError } from '#common/domain/errors.js';
import { OrdersFacade } from '../../../../../orders/index.js';
import { type IShipmentRepository, SHIPMENT_REPOSITORY } from '../../ports/shipment.repository.interface.js';
import { ShipmentTracker } from '../../services/shipment.tracker.js';
import { RefreshTrackingCommand } from './refresh-tracking.command.js';

@CommandHandler(RefreshTrackingCommand)
export class RefreshTrackingHandler implements ICommandHandler<RefreshTrackingCommand> {
  constructor(
    @Inject(SHIPMENT_REPOSITORY) private readonly shipments: IShipmentRepository,
    private readonly orders: OrdersFacade,
    private readonly tracker: ShipmentTracker,
  ) {}

  async execute({ orderId, customerUserId }: RefreshTrackingCommand): Promise<void> {
    const order = await this.orders.find(orderId);
    if (!order || (customerUserId !== null && order.customerUserId !== customerUserId))
      throw new NotFoundError('The requested record was not found.');
    for (const shipment of await this.shipments.listOfOrder(orderId)) await this.tracker.refresh(shipment);
  }
}
