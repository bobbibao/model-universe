import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { EVENT_PUBLISHER, type IEventPublisher } from '#common/application/events/event-publisher.interface.js';
import { returnReceivedEvent, returnRejectedEvent } from '#events/returns.events.js';
import { paidForUnits } from '../../../domain/return.policy.js';
import { ReturnChanger } from '../../services/return.changer.js';
import { ReviewReturnCommand } from './review-return.command.js';

@CommandHandler(ReviewReturnCommand)
export class ReviewReturnHandler implements ICommandHandler<ReviewReturnCommand> {
  constructor(
    private readonly changer: ReturnChanger,
    @Inject(EVENT_PUBLISHER) private readonly events: IEventPublisher,
  ) {}

  execute({ returnId, adminUserId, review }: ReviewReturnCommand): Promise<void> {
    return this.changer.change(returnId, async (request, order, transaction) => {
      const { orderId, customerUserId, lines } = request.props;
      const about = { returnId, orderId, customerUserId };
      const now = new Date();
      if (review.decision === 'REJECTED') {
        request.reject(review.note, adminUserId, now);
        await this.events.publish([returnRejectedEvent.of({ ...about, note: review.note })], { transaction });
        return;
      }
      const { findings, note } = review;
      const maxRefunds = new Map(
        lines.map(({ id, orderItemId, quantity }) => [id, paidForUnits(order, orderItemId, quantity)]),
      );
      request.receive(findings, maxRefunds, note, adminUserId, now);
      const proposedRefundVnd = findings.reduce((sum, { refundAmountVnd }) => sum + refundAmountVnd, 0);
      await this.events.publish([returnReceivedEvent.of({ ...about, proposedRefundVnd, note })], { transaction });
    });
  }
}
