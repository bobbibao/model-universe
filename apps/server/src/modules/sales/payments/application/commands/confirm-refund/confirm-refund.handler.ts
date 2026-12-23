import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { EVENT_PUBLISHER, type IEventPublisher } from '#common/application/events/event-publisher.interface.js';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { ConflictError, NotFoundError } from '#common/domain/errors.js';
import { refundCompletedEvent } from '#events/payments.events.js';
import { type IPaymentLedger, PAYMENT_LEDGER } from '../../ports/payment-ledger.interface.js';
import { type IRefundRepository, REFUND_REPOSITORY } from '../../ports/refund.repository.interface.js';
import { RefundSourceRegistry } from '../../services/refund-source.registry.js';
import { ConfirmRefundCommand } from './confirm-refund.command.js';

/** Lock order: bank reference, the record the money belongs to, refund. */
@CommandHandler(ConfirmRefundCommand)
export class ConfirmRefundHandler implements ICommandHandler<ConfirmRefundCommand> {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(REFUND_REPOSITORY) private readonly refunds: IRefundRepository,
    @Inject(PAYMENT_LEDGER) private readonly ledger: IPaymentLedger,
    @Inject(EVENT_PUBLISHER) private readonly events: IEventPublisher,
    private readonly sources: RefundSourceRegistry,
  ) {}

  async execute({ refundId, payout, verifiedBy }: ConfirmRefundCommand): Promise<boolean> {
    const requested = await this.refunds.find(refundId);
    if (!requested) throw new NotFoundError('The requested record was not found.');
    const { purpose, entityId } = requested.props;
    const { externalReference } = payout;
    const source = this.sources.source(purpose);

    return this.unitOfWork.run(async (transaction) => {
      await this.ledger.lockReference(externalReference, transaction);
      await source.lock(entityId, transaction);
      const refund = await this.refunds.lockById(refundId, transaction);
      if (!refund) throw new NotFoundError('The requested record was not found.');
      if (!refund.confirm(payout, new Date())) return false;

      const isUsed =
        (await this.refunds.isUsed(payout, transaction)) ||
        (await this.ledger.findByReference(externalReference, transaction)) !== null;
      if (isUsed)
        throw new ConflictError('This bank reference belongs to another transfer.', {
          reason: 'PAYMENT_REFERENCE_REUSED',
        });

      const { amountVnd, approvedByUserId, requestedByUserId, reason } = refund.props;
      const actorUserId = approvedByUserId ?? requestedByUserId;
      const paid = { refundId, amountVnd, externalReference, actorUserId, reason, verifiedBy };
      await source.recordRefund(entityId, paid, transaction);
      await this.refunds.save(refund, transaction);
      const completed = { refundId, purpose, entityId, amountVnd, externalReference, verifiedBy };
      await this.events.publish([refundCompletedEvent.of(completed)], { transaction });
      return true;
    });
  }
}
