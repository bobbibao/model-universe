import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { EVENT_PUBLISHER, type IEventPublisher } from '#common/application/events/event-publisher.interface.js';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { ConflictError } from '#common/domain/errors.js';
import { refundDecidedEvent, refundRequestedEvent } from '#events/refunds.events.js';
import { paymentMemo } from '../../../../payments/index.js';
import { Refund, type SourceRefundPurpose } from '../../../domain/refund.entity.js';
import { type IRefundRepository, REFUND_REPOSITORY } from '../../ports/refund.repository.interface.js';
import { AutomaticPayoutSender } from '../../services/automatic-payout.sender.js';
import { SourceRefundPlanner } from '../../services/source-refund.planner.js';
import { type IRefundView, toRefundView } from '../../queries/refund.view.js';
import { RefundToSourceCommand } from './refund-to-source.command.js';

const REASONS: Record<SourceRefundPurpose, (entityId: number) => string> = {
  purchase_refund: (id) => `Hoàn về tài khoản đã thanh toán đơn ${paymentMemo({ type: 'order', id })} sau khi huỷ`,
  hold_refund: (id) => `Hoàn cọc giữ hàng #${id} về tài khoản đã thanh toán`,
};

@CommandHandler(RefundToSourceCommand)
export class RefundToSourceHandler implements ICommandHandler<RefundToSourceCommand> {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(REFUND_REPOSITORY) private readonly refunds: IRefundRepository,
    @Inject(EVENT_PUBLISHER) private readonly events: IEventPublisher,
    private readonly planner: SourceRefundPlanner,
    private readonly sender: AutomaticPayoutSender,
  ) {}

  async execute(command: RefundToSourceCommand): Promise<IRefundView> {
    const refund = await this.create(command);
    if (!refund.isAutomatic) return toRefundView(refund);
    await this.sender.send(refund);
    return toRefundView((await this.refunds.find(refund.props.id)) ?? refund);
  }

  private create({ purpose, entityId, staffUserId }: RefundToSourceCommand): Promise<Refund> {
    return this.unitOfWork.run(async (transaction) => {
      await this.refunds.lockRefundsToSource(transaction);
      const now = new Date();
      const plan = await this.planner.plan(purpose, entityId, now, transaction);
      const earlier = await this.refunds.listStatuses(purpose, entityId, transaction);
      const isTaken = staffUserId === null ? earlier.length > 0 : earlier.some((status) => status !== 'rejected');
      if (isTaken) throw this.unavailable('existing_refund');
      if (!plan.isPossible) throw this.unavailable(plan.reason);

      const { amountVnd } = plan;
      const refundId = await this.refunds.nextId(transaction);
      const reason = REASONS[purpose](entityId);
      const terms = { ...plan, purpose, entityId, reason, staffUserId, attempt: earlier.length + 1 };
      const refund = Refund.toSource(refundId, terms, now);
      await this.refunds.add(refund, transaction);
      const facts = { refundId, purpose, entityId, amountVnd };
      const created = refund.isAutomatic
        ? refundDecidedEvent.of({ ...facts, isApproved: true })
        : refundRequestedEvent.of({ ...facts, isByCustomer: false });
      await this.events.publish([created], { transaction });
      return refund;
    });
  }

  private unavailable(reason: string): ConflictError {
    return new ConflictError(`The money cannot go back to the paying account: ${reason}.`, {
      reason: 'REFUND_TO_SOURCE_UNAVAILABLE',
    });
  }
}
