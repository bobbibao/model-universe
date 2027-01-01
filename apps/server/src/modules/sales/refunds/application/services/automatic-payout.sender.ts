import { Inject, Injectable, Logger } from '@nestjs/common';
import { CommandBus } from '@nestjs/cqrs';
import { EVENT_PUBLISHER, type IEventPublisher } from '#common/application/events/event-publisher.interface.js';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { DomainError } from '#common/domain/domain.error.js';
import { refundNeedsAttentionEvent } from '#events/refunds.events.js';
import type { Refund } from '../../domain/refund.entity.js';
import { SendRefundPayoutCommand } from '../commands/send-refund-payout/send-refund-payout.command.js';
import { type IRefundRepository, REFUND_REPOSITORY } from '../ports/refund.repository.interface.js';

/** Sends refunds that the policy approved, and hands them to staff when that does not work. */
@Injectable()
export class AutomaticPayoutSender {
  private readonly logger = new Logger(AutomaticPayoutSender.name);

  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(REFUND_REPOSITORY) private readonly refunds: IRefundRepository,
    @Inject(EVENT_PUBLISHER) private readonly events: IEventPublisher,
    private readonly commandBus: CommandBus,
  ) {}

  /**
   * Before payOS was asked, a failure means that nothing was sent: the refund goes back to review. Afterwards the
   * outcome is unknown: the refund stays, and is never sent again without a person.
   */
  async send({ props: { id, version } }: Refund): Promise<void> {
    try {
      await this.commandBus.execute(new SendRefundPayoutCommand(id, version, null));
    } catch (error) {
      this.logger.warn({ err: error, refundId: id }, 'Automatic refund not sent');
      await this.handOver(id, error);
    }
  }

  /** Does nothing to a refund that payOS was asked to pay. */
  async returnToReview(refundId: number, reason: string): Promise<void> {
    await this.unitOfWork.run(async (transaction) => {
      const refund = await this.refunds.lockById(refundId, transaction);
      if (!refund?.returnToReview(reason, new Date())) return;
      await this.refunds.save(refund, transaction);
      await this.events.publish([this.attention(refund, 'returned_to_review', reason)], { transaction });
    });
  }

  private async handOver(refundId: number, error: unknown): Promise<void> {
    const [message, code] =
      error instanceof DomainError ? [error.message, error.reason] : ['Internal error', undefined];
    const refund = await this.refunds.find(refundId);
    if (!refund?.props.payout) {
      await this.returnToReview(refundId, message);
      return;
    }
    // Another process sends it already, or the outcome is known.
    if (code === 'REFUND_CHANGED' || refund.props.status !== 'approved') return;
    await this.unitOfWork.run((transaction) =>
      this.events.publish([this.attention(refund, 'payout_unconfirmed', message)], { transaction }),
    );
  }

  private attention({ props }: Refund, problem: 'returned_to_review' | 'payout_unconfirmed', detail: string) {
    const { id: refundId, purpose, entityId, amountVnd } = props;
    return refundNeedsAttentionEvent.of({ refundId, purpose, entityId, amountVnd, problem, detail });
  }
}
