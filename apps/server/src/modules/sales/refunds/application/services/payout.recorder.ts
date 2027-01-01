import { createHash } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { CommandBus } from '@nestjs/cqrs';
import { EVENT_PUBLISHER, type IEventPublisher } from '#common/application/events/event-publisher.interface.js';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { NotFoundError } from '#common/domain/errors.js';
import { refundNeedsAttentionEvent } from '#events/refunds.events.js';
import { type IProviderPayout, isRefusedByProvider } from '../../domain/payout.js';
import type { Refund } from '../../domain/refund.entity.js';
import { ConfirmRefundCommand } from '../commands/confirm-refund/confirm-refund.command.js';
import { type IRefundRepository, REFUND_REPOSITORY } from '../ports/refund.repository.interface.js';

/** Writes down what payOS says about the transfer of a refund, and completes the refund once the money left. */
@Injectable()
export class PayoutRecorder {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(REFUND_REPOSITORY) private readonly refunds: IRefundRepository,
    @Inject(EVENT_PUBLISHER) private readonly events: IEventPublisher,
    private readonly commandBus: CommandBus,
  ) {}

  async record(refundId: number, payout: IProviderPayout, actorUserId: number | null): Promise<Refund> {
    const refund = await this.unitOfWork.run(async (transaction) => {
      const refund = await this.refunds.lockById(refundId, transaction);
      if (!refund) throw new NotFoundError('The requested record was not found.');
      if (refund.props.status === 'completed') return refund;
      refund.recordPayout(payout, actorUserId, new Date());
      await this.refunds.save(refund, transaction);
      const { purpose, entityId, amountVnd, payout: progress } = refund.props;
      if (progress && isRefusedByProvider(progress.state)) {
        const failed = { refundId, purpose, entityId, amountVnd, detail: progress.state };
        await this.events.publish([refundNeedsAttentionEvent.of({ ...failed, problem: 'payout_failed' })], {
          transaction,
        });
      }
      return refund;
    });
    const { status, amountVnd, accountHash, payout: progress } = refund.props;
    if (status === 'completed' || progress?.state !== 'SUCCEEDED') return refund;

    // Its own transaction: after a crash in between, the next check of open payouts completes the refund.
    const { providerId = '', transactionId = '' } = progress;
    const paid = {
      isSucceeded: true,
      amountVnd,
      accountHash,
      externalReference: `PAYOS:${transactionId}`.toUpperCase(),
      eventId: createHash('sha256').update(`payos:${providerId}:${transactionId}`).digest('hex'),
    };
    await this.commandBus.execute(new ConfirmRefundCommand(refundId, paid, 'payos_signed_api'));
    return (await this.refunds.find(refundId)) ?? refund;
  }
}
