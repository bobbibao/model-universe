import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { EVENT_PUBLISHER, type IEventPublisher } from '#common/application/events/event-publisher.interface.js';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { NotFoundError } from '#common/domain/errors.js';
import { orderCompletedEvent, orderDeliveredEvent, orderShippedEvent } from '#events/orders.events.js';
import { type IOrderRepository, ORDER_REPOSITORY } from '../../ports/order.repository.interface.js';
import { ChangeOrderStatusCommand } from './change-order-status.command.js';

@CommandHandler(ChangeOrderStatusCommand)
export class ChangeOrderStatusHandler implements ICommandHandler<ChangeOrderStatusCommand> {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(ORDER_REPOSITORY) private readonly orders: IOrderRepository,
    @Inject(EVENT_PUBLISHER) private readonly events: IEventPublisher,
  ) {}

  execute({ orderId, status, staffUserId }: ChangeOrderStatusCommand): Promise<void> {
    return this.unitOfWork.run(async (transaction) => {
      const [order] = await this.orders.lock([orderId], transaction);
      if (!order) throw new NotFoundError('The requested record was not found.');
      order.moveOnByHand(status, staffUserId, new Date());
      await this.orders.saveProgress(order, transaction);
      const { customerUserId } = order.props;
      const moved = (status === 'SHIPPED' ? orderShippedEvent : orderDeliveredEvent).of({ orderId });
      const completed = order.isCompleted ? [orderCompletedEvent.of({ orderId, customerUserId })] : [];
      await this.events.publish([moved, ...completed], { transaction });
    });
  }
}
