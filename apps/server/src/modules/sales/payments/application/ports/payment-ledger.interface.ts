import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type { ILedgerEntry, IRecordedTransfer } from '../../domain/ledger-entry.js';
import type { IProviderPayment, IProviderTransaction } from './payment-gateway.interface.js';

export interface INewLedgerEntry extends ILedgerEntry {
  /** Who verified the money; for payOS, the customer who paid. */
  readonly actorUserId: number | null;
  readonly reason: string;
}

/** An entry as it is kept. `collection`: the cash on delivery that arrived in full. */
export interface IOrderTransfer extends INewLedgerEntry {
  readonly id: number;
  readonly createdAt: Date;
}

/** What a payment was for: an order, also when a checkout session became it, or a hold. */
export interface IPaidRecord {
  readonly type: 'order' | 'reservation';
  readonly id: number;
}

/** One payment as payOS confirmed it, with the account that paid. */
export interface IPaymentSource extends Omit<IProviderTransaction, 'reference'> {
  readonly id: number;
}

/** Append-only: the database refuses to change or delete an entry. */
export interface IPaymentLedger {
  /** Serializes everyone who records the same transfer, until the transaction ends. Take it before the payable's row. */
  lockReference(externalReference: string, transaction: ITransaction): Promise<void>;
  /** The entry of this transfer in any ledger of the shop, however its reference was written. */
  findByReference(externalReference: string, transaction: ITransaction): Promise<IRecordedTransfer | null>;
  /** Every entry of these orders, the oldest first; the ids count upfront money and collections apart. */
  listOfOrders(orderIds: readonly number[], transaction?: ITransaction): Promise<IOrderTransfer[]>;
  /** The upfront money of the order that went back to the customer. */
  refundedVnd(orderId: number, transaction: ITransaction): Promise<number>;
  add(entry: INewLedgerEntry, transaction: ITransaction): Promise<void>;
  /** Keeps the paying accounts and answers with the transactions that were not known yet. */
  addSources(
    linkId: number,
    payment: Pick<IProviderPayment, 'transactions' | 'verifiedBy'>,
    transaction: ITransaction,
  ): Promise<IProviderTransaction[]>;
  /** Every payment payOS confirmed for this record, the oldest first. */
  listSources(record: IPaidRecord, transaction: ITransaction): Promise<IPaymentSource[]>;
}

export const PAYMENT_LEDGER = Symbol('PAYMENT_LEDGER');
