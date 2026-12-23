import { Inject, Injectable } from '@nestjs/common';
import { EVENT_PUBLISHER, type IEventPublisher } from '#common/application/events/event-publisher.interface.js';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { ConflictError, NotFoundError } from '#common/domain/errors.js';
import { refundCompletedEvent } from '#events/refunds.events.js';
import { PaymentsFacade } from '../../../payments/index.js';
import type { IBankPayout, Refund, RefundVerifier } from '../../domain/refund.entity.js';
import { type IRefundRepository, REFUND_REPOSITORY } from '../ports/refund.repository.interface.js';
import { RefundSourceRegistry } from './refund-source.registry.js';

interface ICompletion {
  readonly refundId: number;
  readonly transfer: Pick<IBankPayout, 'externalReference' | 'eventId'>;
  readonly verifiedBy: RefundVerifier;
  /** Applies the rule of this kind of proof; `false` when the transfer is recorded already. */
  readonly confirm: (refund: Refund) => boolean | Promise<boolean>;
}

/**
 * Money left the shop's account, whoever proved it: one ledger entry and one event, and a transfer counts once. Lock
 * order: bank reference, the record the money belongs to, refund.
 */
@Injectable()
export class RefundCompleter {
  constructor(
    @Inject(REFUND_REPOSITORY) private readonly refunds: IRefundRepository,
    private readonly payments: PaymentsFacade,
    @Inject(EVENT_PUBLISHER) private readonly events: IEventPublisher,
    private readonly sources: RefundSourceRegistry,
  ) {}

  async complete(
    { refundId, transfer, verifiedBy, confirm }: ICompletion,
    transaction: ITransaction,
  ): Promise<{ readonly refund: Refund; readonly isNew: boolean }> {
    const known = await this.refunds.find(refundId, transaction);
    if (!known) throw new NotFoundError('The requested record was not found.');
    const { purpose, entityId } = known.props;
    const { externalReference } = transfer;
    const source = this.sources.source(purpose);

    await this.payments.lockReference(externalReference, transaction);
    await source.lock(entityId, transaction);
    const refund = await this.refunds.lockById(refundId, transaction);
    if (!refund) throw new NotFoundError('The requested record was not found.');
    if (!(await confirm(refund))) return { refund, isNew: false };

    const { amountVnd, approvedByUserId, requestedByUserId, reason } = refund.props;
    const isUsed =
      (await this.refunds.isUsed(transfer, transaction)) ||
      (await this.payments.isRecorded(externalReference, transaction));
    if (isUsed)
      throw new ConflictError('This bank reference belongs to another transfer.', {
        reason: 'PAYMENT_REFERENCE_REUSED',
      });

    const actorUserId = approvedByUserId ?? requestedByUserId;
    const paid = { refundId, amountVnd, externalReference, actorUserId, reason, verifiedBy };
    await source.recordRefund(entityId, paid, transaction);
    await this.refunds.save(refund, transaction);
    const completed = { refundId, purpose, entityId, amountVnd, externalReference, verifiedBy };
    await this.events.publish([refundCompletedEvent.of(completed)], { transaction });
    return { refund, isNew: true };
  }
}
