import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { EVENT_PUBLISHER, type IEventPublisher } from '#common/application/events/event-publisher.interface.js';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { NotFoundError } from '#common/domain/errors.js';
import { refundDecidedEvent } from '#events/refunds.events.js';
import { type IRefundRepository, REFUND_REPOSITORY } from '../../ports/refund.repository.interface.js';
import { type IRefundView, toRefundView } from '../../queries/refund.view.js';
import { DecideRefundCommand } from './decide-refund.command.js';

@CommandHandler(DecideRefundCommand)
export class DecideRefundHandler implements ICommandHandler<DecideRefundCommand> {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(REFUND_REPOSITORY) private readonly refunds: IRefundRepository,
    @Inject(EVENT_PUBLISHER) private readonly events: IEventPublisher,
  ) {}

  execute({ refundId, decision }: DecideRefundCommand): Promise<IRefundView> {
    return this.unitOfWork.run(async (transaction) => {
      const refund = await this.refunds.lockById(refundId, transaction);
      if (!refund) throw new NotFoundError('The requested record was not found.');
      refund.decide(decision, new Date());
      await this.refunds.save(refund, transaction);
      const { purpose, entityId, amountVnd } = refund.props;
      const { isApproved } = decision;
      const decided = refundDecidedEvent.of({ refundId, purpose, entityId, amountVnd, isApproved });
      await this.events.publish([decided], { transaction });
      return toRefundView(refund);
    });
  }
}
