import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { type ITransaction, type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { ConflictError } from '#common/domain/errors.js';
import { PaymentsFacade } from '../../../../../../sales/payments/index.js';
import type { IRedemptionSplit, Pawn } from '../../../../domain/pawns/pawn.entity.js';
import { type INewPawnPayment, type IPawnRepository, PAWN_REPOSITORY } from '../../ports/pawn.repository.interface.js';
import { PawnChanger } from '../../services/pawn.changer.js';
import { type RecordedPawnPaymentKind, RecordPawnPaymentCommand } from './record-pawn-payment.command.js';

const NOTHING_SPLIT: IRedemptionSplit = { principalVnd: 0, interestVnd: 0, creditAppliedVnd: 0 };

/** Lock order: bank reference, contract. */
@CommandHandler(RecordPawnPaymentCommand)
export class RecordPawnPaymentHandler implements ICommandHandler<RecordPawnPaymentCommand> {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(PAWN_REPOSITORY) private readonly pawns: IPawnRepository,
    private readonly payments: PaymentsFacade,
    private readonly changer: PawnChanger,
  ) {}

  execute({ change, kind, transfer }: RecordPawnPaymentCommand): Promise<void> {
    const { requestId, actorUserId, expectedVersion } = change;
    const { amountVnd, externalReference, reason } = transfer;
    return this.unitOfWork.run(async (transaction) => {
      await this.payments.lockReference(externalReference, transaction);
      const pawn = await this.changer.lock(change, transaction);
      const known = await this.pawns.findPayment(externalReference, transaction);
      if (known?.pawnContractId === requestId && known.kind === kind && known.amountVnd === amountVnd) return;
      if (known || (await this.payments.isRecorded(externalReference, transaction)))
        throw new ConflictError('This bank reference belongs to another transfer.', {
          reason: 'PAYMENT_REFERENCE_REUSED',
        });

      pawn.assertVersion(expectedVersion);
      const { metadata, ...split } = await this.apply(pawn, kind, amountVnd, transaction);
      await this.pawns.addPayment(
        { pawnContractId: requestId, actorUserId, kind, ...transfer, ...split, metadata },
        transaction,
      );
      const { dueAt, terms } = pawn.props;
      const { principalVnd, interestVnd } = split;
      const details = { amountVnd, principalVnd, interestVnd, externalReference, reason, dueAt, policy: terms?.policy };
      await this.changer.record(pawn, actorUserId, { action: kind, details }, transaction);
    });
  }

  private async apply(
    pawn: Pawn,
    kind: RecordedPawnPaymentKind,
    amountVnd: number,
    transaction: ITransaction,
  ): Promise<IRedemptionSplit & Pick<INewPawnPayment, 'metadata'>> {
    const now = new Date();
    if (kind === 'disbursement') {
      pawn.disburse(amountVnd, now);
      return { ...NOTHING_SPLIT, principalVnd: amountVnd, metadata: {} };
    }
    const payments = await this.pawns.listPayments(pawn.props.id, transaction);
    if (kind === 'extension_credit') {
      const extensionRequestId = pawn.prepayExtension(amountVnd, payments);
      return { ...NOTHING_SPLIT, metadata: { extensionRequestId } };
    }
    return { ...pawn.redeem(amountVnd, payments, now), metadata: {} };
  }
}
