import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { EVENT_PUBLISHER, type IEventPublisher } from '#common/application/events/event-publisher.interface.js';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { NotFoundError } from '#common/domain/errors.js';
import { orderCancellationRejectedEvent } from '#events/orders.events.js';
import { rejectionNote } from '../../../domain/cancellation.policy.js';
import { type IOrderRepository, ORDER_REPOSITORY } from '../../ports/order.repository.interface.js';
import { RejectCancellationCommand } from './reject-cancellation.command.js';

@CommandHandler(RejectCancellationCommand)
export class RejectCancellationHandler implements ICommandHandler<RejectCancellationCommand> {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(ORDER_REPOSITORY) private readonly orders: IOrderRepository,
    @Inject(EVENT_PUBLISHER) private readonly events: IEventPublisher,
  ) {}

  execute({ orderId, staffUserId, note }: RejectCancellationCommand): Promise<void> {
    const decisionNote = rejectionNote(note);
    return this.unitOfWork.run(async (transaction) => {
      const [order] = await this.orders.lock([orderId], transaction);
      if (!order) throw new NotFoundError('The requested record was not found.');
      order.rejectCancellation(staffUserId, decisionNote, new Date());
      await this.orders.saveProgress(order, transaction);
      await this.events.publish([orderCancellationRejectedEvent.of({ orderId, note })], { transaction });
    });
  }
}
