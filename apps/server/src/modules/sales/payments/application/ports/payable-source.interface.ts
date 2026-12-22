import type { ITransaction } from '../../../../../common/application/unit-of-work.interface.js';
import type { ReceiptKind } from '../../domain/ledger-entry.js';
import type { IPayableSnapshot } from '../../domain/payable-snapshot.interface.js';
import type { PayableType } from '../../domain/payable.js';

export interface IAppliedReceipt {
  readonly kind: ReceiptKind;
  readonly amountVnd: number;
  /** Everything received so far, this receipt included. */
  readonly receivedVnd: number;
  /** Nothing is left to pay. */
  readonly isSettled: boolean;
  readonly externalReference: string;
}

/** The module that owns a payable type implements this and registers it with `PaymentsFacade`. */
export interface IPayableSource {
  readonly type: PayableType;
  /** The current facts. With a transaction, the row stays locked until it ends. */
  find(id: number, transaction?: ITransaction): Promise<IPayableSnapshot | null>;
  /**
   * Takes the money in the same transaction and answers with the order it belongs to (a checkout session becomes an
   * order here). Refusals belong in the snapshot: an error rolls the whole payment back and the provider sends it again.
   */
  applyReceipt(id: number, receipt: IAppliedReceipt, transaction: ITransaction): Promise<number>;
}
