import { ConflictError } from '#common/domain/errors.js';

/** Money staff or payOS verified: the upfront transfer, one more before shipping, or the cash on delivery. */
export type ReceiptKind = 'receipt' | 'topup' | 'collection';

export interface ILedgerEntry {
  readonly orderId: number;
  readonly kind: ReceiptKind | 'refund';
  readonly amountVnd: number;
  readonly externalReference: string;
}

/** A transfer that is in a ledger of the shop already; `other` ones are in the ledger of another module. */
export interface IRecordedTransfer {
  readonly orderId: number | null;
  readonly kind: ILedgerEntry['kind'] | 'other';
  readonly amountVnd: number;
}

/** One bank reference is one money event: the same entry again is a replay, anything else is refused. */
export const isReplay = (
  recorded: IRecordedTransfer | null,
  entry: Pick<ILedgerEntry, 'orderId' | 'kind' | 'amountVnd'>,
): boolean => {
  if (!recorded) return false;
  if (recorded.orderId === entry.orderId && recorded.kind === entry.kind && recorded.amountVnd === entry.amountVnd)
    return true;
  throw new ConflictError('This bank reference belongs to another transfer.', { reason: 'PAYMENT_REFERENCE_REUSED' });
};
