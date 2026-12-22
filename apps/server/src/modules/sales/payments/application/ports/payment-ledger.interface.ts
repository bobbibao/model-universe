import type { ITransaction } from '../../../../../common/application/unit-of-work.interface.js';
import type { ILedgerEntry, ReceiptKind } from '../../domain/ledger-entry.js';
import type { IProviderPayment, IProviderTransaction } from './payment-gateway.interface.js';

export interface INewLedgerEntry extends ILedgerEntry {
  readonly kind: ReceiptKind;
  /** Who verified the money; for payOS, the customer who paid. */
  readonly actorUserId: number | null;
  readonly reason: string;
}

/** Append-only: the database refuses to change or delete an entry. */
export interface IPaymentLedger {
  /** Serializes everyone who records the same transfer, until the transaction ends. Take it before the payable's row. */
  lockReference(externalReference: string, transaction: ITransaction): Promise<void>;
  /** The entry of this transfer, however its reference was written. */
  findByReference(externalReference: string, transaction: ITransaction): Promise<ILedgerEntry | null>;
  add(entry: INewLedgerEntry, transaction: ITransaction): Promise<void>;
  /** Keeps the paying accounts and answers with the transactions that were not known yet. */
  addSources(
    linkId: number,
    payment: Pick<IProviderPayment, 'transactions' | 'verifiedBy'>,
    transaction: ITransaction,
  ): Promise<IProviderTransaction[]>;
}

export const PAYMENT_LEDGER = Symbol('PAYMENT_LEDGER');
