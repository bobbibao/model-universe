import { Inject, Injectable } from '@nestjs/common';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { ConflictError, NotFoundError } from '#common/domain/errors.js';
import type { IPaidRefund, IRefundLiability, IRefundSource } from '../../../../../sales/refunds/index.js';
import type { Pawn } from '../../../domain/pawns/pawn.entity.js';
import { type IPawnRepository, PAWN_REPOSITORY } from '../ports/pawn.repository.interface.js';
import { DisposalReader } from './disposal.reader.js';

/** These refunds always wait for a person, so there is nothing to refund automatically. */
const NOTHING_REFUNDABLE = Promise.resolve<number[]>([]);

const lockPawn = async (pawns: IPawnRepository, id: number, transaction: ITransaction): Promise<Pawn> => {
  const pawn = await pawns.lock(id, transaction);
  if (!pawn) throw new NotFoundError('The requested record was not found.');
  return pawn;
};

/** Interest a customer prepaid for an extension and did not use. */
@Injectable()
export class PawnCreditRefundSource implements IRefundSource {
  readonly purpose = 'pawn_credit_refund';

  constructor(@Inject(PAWN_REPOSITORY) private readonly pawns: IPawnRepository) {}

  async lock(pawnId: number, transaction: ITransaction): Promise<IRefundLiability> {
    const pawn = await lockPawn(this.pawns, pawnId, transaction);
    const payments = await this.pawns.listPayments(pawnId, transaction);
    const owedVnd = payments.reduce((sum, { kind, amountVnd, creditAppliedVnd }) => {
      if (kind === 'extension_credit') return sum + amountVnd;
      return sum - (kind === 'credit_refund' ? amountVnd : creditAppliedVnd);
    }, 0);
    return {
      customerUserId: pawn.props.userId,
      owedVnd: Math.max(0, owedVnd),
      hasDeduction: true,
      refusal: pawn.creditRefusal(),
    };
  }

  listRefundable(): Promise<number[]> {
    return NOTHING_REFUNDABLE;
  }

  async recordRefund(pawnContractId: number, refund: IPaidRefund, transaction: ITransaction): Promise<void> {
    const { refundId, amountVnd, externalReference, actorUserId, reason, verifiedBy } = refund;
    await this.pawns.addPayment(
      {
        pawnContractId,
        actorUserId,
        kind: 'credit_refund',
        amountVnd,
        principalVnd: 0,
        interestVnd: 0,
        creditAppliedVnd: 0,
        externalReference,
        reason,
        metadata: { operationId: refundId, verifiedBy },
      },
      transaction,
    );
    const details = { operationId: refundId, reference: externalReference, amountVnd, verifiedBy };
    const event = { requestId: pawnContractId, actorUserId, action: 'credit_refund_confirmed', details };
    await this.pawns.addEvent(event, transaction);
  }
}

/** What is left for the customer after the sale of their unit paid the loan. */
@Injectable()
export class DisposalSurplusRefundSource implements IRefundSource {
  readonly purpose = 'pawn_disposal_surplus';

  constructor(
    @Inject(PAWN_REPOSITORY) private readonly pawns: IPawnRepository,
    private readonly disposals: DisposalReader,
  ) {}

  async lock(pawnId: number, transaction: ITransaction): Promise<IRefundLiability> {
    const pawn = await lockPawn(this.pawns, pawnId, transaction);
    const liability = { customerUserId: pawn.props.userId, hasDeduction: true };
    try {
      pawn.assertDisposed();
      if (pawn.props.disposalStatement) throw new ConflictError('Finish the signed statement about the sale first.');
      const entries = await this.pawns.listDisposalEntries(pawnId, transaction);
      await this.disposals.assertReconciled(pawn, entries, transaction);
      const { surplusVnd } = await this.disposals.amounts(pawn, entries, new Date(), transaction);
      return { ...liability, owedVnd: surplusVnd, refusal: null };
    } catch (error) {
      if (!(error instanceof ConflictError)) throw error;
      return { ...liability, owedVnd: 0, refusal: error };
    }
  }

  listRefundable(): Promise<number[]> {
    return NOTHING_REFUNDABLE;
  }

  async recordRefund(pawnContractId: number, refund: IPaidRefund, transaction: ITransaction): Promise<void> {
    const { refundId, amountVnd, externalReference, actorUserId, reason, verifiedBy } = refund;
    await this.pawns.addDisposalEntry(
      {
        pawnContractId,
        actorUserId,
        kind: 'surplus',
        amountVnd,
        costsVnd: 0,
        orderItemId: null,
        externalReference,
        statement: null,
        reason,
      },
      transaction,
    );
    const details = { operationId: refundId, reference: externalReference, amountVnd, verifiedBy };
    const event = { requestId: pawnContractId, actorUserId, action: 'surplus_provider_confirmed', details };
    await this.pawns.addEvent(event, transaction);
  }
}
