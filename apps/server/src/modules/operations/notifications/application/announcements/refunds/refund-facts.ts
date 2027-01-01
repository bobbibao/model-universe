import type { RefundsFacade } from '../../../../../sales/refunds/index.js';

interface IRefundEvent {
  readonly refundId: number;
  readonly purpose: 'purchase_refund' | 'hold_refund' | 'pawn_credit_refund' | 'pawn_disposal_surplus';
  readonly entityId: number;
  readonly amountVnd: number;
}

export interface IRefundFacts extends IRefundEvent {
  readonly customerUserId: number | null;
  /** The account that paid, with most of its number hidden; `null` when somebody named the account. */
  readonly sourceAccount: string | null;
}

/** Who a refund belongs to and where it goes. */
export const findRefundFacts = async (
  refunds: RefundsFacade,
  { refundId, purpose, entityId, amountVnd }: IRefundEvent,
): Promise<IRefundFacts> => {
  const [customerUserId, known] = await Promise.all([
    refunds.findCustomer(purpose, entityId),
    refunds.list(purpose, entityId),
  ]);
  const source = known.find(({ id }) => id === refundId)?.paidFrom;
  const sourceAccount = source ? `${source.bankName ?? 'Ngân hàng'} ${source.maskedAccount}` : null;
  return { refundId, purpose, entityId, amountVnd, customerUserId, sourceAccount };
};
