import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type { ReceiptKind } from '../../domain/ledger-entry.js';
import type { IPayableSnapshot } from '../../domain/payable-snapshot.interface.js';
import type { PayableType } from '../../domain/payable.js';

export interface IAppliedReceipt {
  readonly kind: ReceiptKind;
  readonly amountVnd: number;
  /**
   * The upfront amount the customer agreed to. For a checkout session it is the amount of the QR they paid, also when
   * they chose another plan since: the order gets the plan of this amount.
   */
  readonly agreedUpfrontVnd: number;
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
   * Records with a customer that were cancelled since then, received upfront money and keep no deduction. Nobody has to
   * ask for these refunds. A type that is never cancelled after a payment has none.
   */
  listRefundable(cancelledSince: Date): Promise<number[]>;
  /**
   * Takes the money in the same transaction and answers with the order it belongs to (a checkout session becomes an
   * order here).
   *
   * What the module already knows belongs in the snapshot. A `DomainError` that a retry cannot help (conflict, not
   * found) refuses the money for good: this transaction rolls back, and money from payOS is reported to staff for a
   * refund. Any other error rolls back too, and payOS sends the payment again.
   */
  applyReceipt(id: number, receipt: IAppliedReceipt, transaction: ITransaction): Promise<number>;
}
