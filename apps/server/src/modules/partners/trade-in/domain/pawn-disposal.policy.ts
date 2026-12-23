import { allocateVnd } from '@mu/domain';
import { ConflictError, NotFoundError } from '#common/domain/errors.js';
import {
  interestByDays,
  type IPawnFlow,
  type IPawnPolicy,
  isCompound,
  type PawnFlowKind,
  pawnStatement,
} from './pawn-interest.policy.js';

// After a disposal the proceeds of the sale pay the documented costs, then the principal, then the interest; the rest
// is the customer's. Every sale and every correction needs a statement the customer signed.

export const DISPOSAL_RULE = 'documented_costs_principal_interest_surplus_v1';

export interface IDisposalCost {
  readonly description: string;
  readonly amountVnd: number;
  readonly evidenceId: number;
  readonly evidenceSha256: string;
}

export interface ISurplusAccount {
  readonly bankName: string;
  readonly accountNumber: string;
  readonly holderName: string;
}

/** What the sale of the unit brought in after discounts and refunds. */
export interface IDisposalSale {
  readonly orderItemId: number;
  readonly orderId: number;
  readonly receiptId: number | null;
  readonly prepaymentId: number | null;
  readonly receiptReference: string;
  readonly refundIds: readonly number[];
  readonly netProceedsVnd: number;
}

export interface IDisposalStatement extends IDisposalSale {
  readonly status: 'offered' | 'accepted';
  readonly rule: typeof DISPOSAL_RULE;
  /** The customer knows that interest goes on until everything is settled. */
  readonly accrualAcknowledged?: boolean;
  /** What an earlier statement about the same sale already counted. */
  readonly previousProceedsVnd: number;
  readonly costs: readonly IDisposalCost[];
  readonly asOf: string;
  readonly interestVnd: number;
  readonly principalAppliedVnd: number;
  readonly interestAppliedVnd: number;
  readonly remainingVnd: number;
  readonly surplusVnd: number;
  readonly agreementText: string;
  readonly signatureEvidenceIds: readonly number[];
  readonly payoutAccount: ISurplusAccount | null;
}

type DisposalEntryKind = 'sale' | 'sale_revision' | 'repayment' | 'surplus';

/** One entry of the ledger of a disposal. */
export interface IDisposalEntry {
  readonly id: number;
  readonly kind: DisposalEntryKind;
  /** Negative for a correction after the buyer got money back. */
  readonly amountVnd: number;
  readonly costsVnd: number;
  readonly orderItemId: number | null;
  readonly externalReference: string | null;
  readonly statement: IDisposalStatement | null;
  readonly createdAt: Date;
}

export interface IDisposalAmounts {
  readonly proceedsVnd: number;
  readonly costsVnd: number;
  readonly repaymentsVnd: number;
  readonly surplusPaidVnd: number;
  readonly principalAppliedVnd: number;
  readonly interestAppliedVnd: number;
  readonly interestVnd: number;
  readonly remainingVnd: number;
  readonly surplusVnd: number;
}

interface IDisposedLoan {
  readonly principalVnd: number;
  readonly policy: IPawnPolicy;
  readonly disbursedAt: Date;
  readonly settledAt: Date | null;
  readonly payments: readonly IPawnFlow[];
}

const sourceKeyOf = ({ id, orderItemId }: Pick<IDisposalEntry, 'id' | 'orderItemId'>): string =>
  orderItemId === null ? `repayment:${id}` : `sale:${orderItemId}`;

const flowKindOf = ({ kind, amountVnd, costsVnd }: IDisposalEntry): PawnFlowKind => {
  if (kind === 'surplus') return 'disposal_surplus';
  return amountVnd - costsVnd < 0 ? 'disposal_reversal' : 'disposal_receipt';
};

const toFlow = (entry: IDisposalEntry): IPawnFlow => ({
  kind: flowKindOf(entry),
  amountVnd: Math.abs(entry.amountVnd - entry.costsVnd),
  principalVnd: 0,
  interestVnd: 0,
  creditAppliedVnd: 0,
  sourceKey: sourceKeyOf(entry),
  createdAt: entry.createdAt,
});

const sumOf = (entries: readonly IDisposalEntry[], ...kinds: DisposalEntryKind[]): number =>
  entries.filter(({ kind }) => kinds.includes(kind)).reduce((sum, { amountVnd }) => sum + amountVnd, 0);

/** Where the money of a disposal went, with these entries of its ledger. */
export const disposalAmounts = (
  loan: IDisposedLoan,
  entries: readonly IDisposalEntry[],
  at: Date,
): IDisposalAmounts => {
  const { principalVnd, policy, disbursedAt } = loan;
  const totals = {
    proceedsVnd: sumOf(entries, 'sale', 'sale_revision'),
    costsVnd: entries.reduce((sum, { costsVnd }) => sum + costsVnd, 0),
    repaymentsVnd: sumOf(entries, 'repayment'),
    surplusPaidVnd: sumOf(entries, 'surplus'),
  };
  if (isCompound(policy)) {
    const flows = [...loan.payments, ...entries.map(toFlow)];
    const statement = pawnStatement(principalVnd, policy, disbursedAt, at, flows);
    return {
      ...totals,
      principalAppliedVnd: statement.disposalPrincipalAppliedVnd,
      interestAppliedVnd: statement.disposalInterestAppliedVnd,
      interestVnd: statement.interestVnd,
      remainingVnd: statement.remainingVnd + Math.max(0, -statement.disposalSurplusVnd),
      surplusVnd: Math.max(0, statement.disposalSurplusVnd + statement.surplusCreditVnd),
    };
  }
  const { interestVnd } = interestByDays(principalVnd, policy, disbursedAt, loan.settledAt ?? at);
  const receivedVnd = totals.proceedsVnd - totals.costsVnd + totals.repaymentsVnd - totals.surplusPaidVnd;
  return {
    ...totals,
    principalAppliedVnd: Math.min(principalVnd, Math.max(0, receivedVnd)),
    interestAppliedVnd: Math.min(interestVnd, Math.max(0, receivedVnd - principalVnd)),
    interestVnd,
    remainingVnd: Math.max(0, principalVnd + interestVnd - receivedVnd),
    surplusVnd: Math.max(0, receivedVnd - principalVnd - interestVnd),
  };
};

interface ITransferRecord {
  readonly id: number;
  readonly amountVnd: number;
  readonly externalReference: string;
  readonly createdAt: Date;
}

/** What payments and returns know about the order the unit was sold in. */
export interface ISaleRecords {
  /** Money collected at delivery. */
  readonly receipt: ITransferRecord | null;
  readonly prepayment: ITransferRecord | null;
  readonly hasOpenReturn: boolean;
  readonly refunds: readonly {
    readonly id: number;
    readonly merchandiseVnd: number;
    readonly lines: readonly { readonly orderItemId: number; readonly merchandiseVnd: number }[] | null;
  }[];
}

/** The order the unit was sold in. */
export interface ISaleOrder extends ISaleRecords {
  readonly id: number;
  readonly status: string;
  readonly paymentStatus: string;
  readonly subtotalVnd: number;
  readonly discountVnd: number;
  readonly totalVnd: number;
  readonly prepaidVnd: number;
  readonly lines: readonly {
    readonly id: number;
    readonly productId: number;
    readonly quantity: number;
    readonly unitPriceVnd: number;
  }[];
}

const saleConflict = (message: string, reason: string) => new ConflictError(message, { reason });

/** The transfer that proves the whole order was paid. */
const proofOfPayment = ({ receipt, prepayment, prepaidVnd, totalVnd }: ISaleOrder): ITransferRecord | null => {
  if (receipt) return receipt.amountVnd + prepaidVnd === totalVnd ? receipt : null;
  return prepayment?.amountVnd === totalVnd && prepaidVnd === totalVnd ? prepayment : null;
};

/** The net proceeds of one unit; refuses a sale that is not delivered, paid and undisputed. */
export const saleProceeds = (
  order: ISaleOrder,
  orderItemId: number,
  productId: number,
  disposedAt: Date,
): IDisposalSale => {
  const line = order.lines.find(({ id }) => id === orderItemId);
  if (line?.productId !== productId || line.quantity !== 1)
    throw new NotFoundError('Choose the sale of this very unit.');
  const proof = proofOfPayment(order);
  if (order.status !== 'DELIVERED' || order.paymentStatus !== 'PAID' || !proof || proof.createdAt < disposedAt)
    throw saleConflict('The sale must be delivered and paid in full.', 'PAWN_SALE_UNCOLLECTED');
  if (order.hasOpenReturn)
    throw saleConflict('Resolve the claim of the buyer before the proceeds are used.', 'PAWN_SALE_DISPUTED');
  const lineValues = order.lines.map(({ id, quantity, unitPriceVnd }) => ({ id, valueVnd: quantity * unitPriceVnd }));
  if (lineValues.reduce((sum, { valueVnd }) => sum + valueVnd, 0) !== order.subtotalVnd)
    throw saleConflict('Correct the totals of the sale first.', 'PAWN_SALE_UNCOLLECTED');
  if (order.lines.length > 1 && order.refunds.some(({ lines, merchandiseVnd }) => !lines && merchandiseVnd > 0))
    throw saleConflict(
      'A refund of this order does not say which goods it was for.',
      'PAWN_REFUND_ALLOCATION_REQUIRED',
    );
  const refundedVnd = order.refunds
    .flatMap(({ lines, merchandiseVnd }) => lines ?? [{ orderItemId, merchandiseVnd }])
    .filter((refund) => refund.orderItemId === orderItemId)
    .reduce((sum, { merchandiseVnd }) => sum + merchandiseVnd, 0);
  const discountVnd = allocateVnd(order.discountVnd, lineValues).get(orderItemId) ?? 0;
  const netProceedsVnd = line.unitPriceVnd - discountVnd - refundedVnd;
  if (netProceedsVnd < 0) throw new ConflictError('More was refunded than the unit was sold for.');
  return {
    orderItemId,
    orderId: order.id,
    receiptId: order.receipt?.id ?? null,
    prepaymentId: order.receipt ? null : proof.id,
    receiptReference: proof.externalReference,
    refundIds: order.refunds.map(({ id }) => id),
    netProceedsVnd,
  };
};

export const isSameSale = (one: IDisposalSale, other: IDisposalSale): boolean =>
  one.netProceedsVnd === other.netProceedsVnd && one.refundIds.join() === other.refundIds.join();

/** The latest entry about each sale. */
export const latestSales = (entries: readonly IDisposalEntry[]): IDisposalEntry[] => [
  ...new Map(
    entries.filter(({ orderItemId }) => orderItemId !== null).map((entry) => [entry.orderItemId, entry]),
  ).values(),
];

/** The sale is still what the customer signed for. */
export const assertSaleUnchanged = (signed: IDisposalSale | null, current: IDisposalSale): void => {
  if (!signed || !isSameSale(signed, current))
    throw saleConflict(
      'The proceeds of the sale changed. The customer has to sign a new statement first.',
      'PAWN_SALE_RECONCILIATION_REQUIRED',
    );
};
