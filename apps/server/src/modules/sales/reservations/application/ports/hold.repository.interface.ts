import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type { Hold, INewHold } from '../../domain/hold.entity.js';
import type { IHoldPayment, INewHoldPayment } from '../../domain/hold-ledger.js';

export interface INewHoldEvent {
  readonly holdId: number;
  /** Who did it; for the system, the customer, and `details.actor` says `system`. */
  readonly actorUserId: number;
  readonly action: string;
  readonly reason: string;
  readonly details: Readonly<Record<string, unknown>>;
}

export interface IHoldEvent extends INewHoldEvent {
  readonly id: number;
  readonly createdAt: Date;
}

/** Holds with their history and their ledger; both are append-only in the database. */
export interface IHoldRepository {
  /** Requests of a customer with the same key wait for each other, also before the first hold exists. */
  lockRequestKey(customerUserId: number, requestKey: string, transaction: ITransaction): Promise<void>;
  findByRequestKey(customerUserId: number, requestKey: string, transaction: ITransaction): Promise<Hold | null>;
  add(hold: INewHold, transaction: ITransaction): Promise<Hold>;
  find(id: number): Promise<Hold | null>;
  /** The hold; nobody else changes it until the transaction ends. */
  lock(id: number, transaction: ITransaction): Promise<Hold | null>;
  save(hold: Hold, transaction: ITransaction): Promise<void>;
  /** The hold that became this order. */
  findIdByOrder(orderId: number): Promise<number | null>;
  /** The newest hundred, of one customer or of all. */
  list(customerUserId?: number): Promise<Hold[]>;
  /** Unpaid holds past their deadline, the longest overdue first; at most a hundred. */
  listExpired(now: Date): Promise<Hold[]>;
  /** Holds without an order whose goods are held and whose deadline is before then. */
  listDue(before: Date): Promise<number[]>;
  /** Ended since then without a dispute, with a customer's money that is still at the shop. */
  listRefundable(endedSince: Date): Promise<number[]>;

  /** Answers with its id. */
  addEvent(event: INewHoldEvent, transaction: ITransaction): Promise<number>;
  /** The oldest first. */
  listEvents(holdId: number, transaction?: ITransaction): Promise<IHoldEvent[]>;

  addPayment(payment: INewHoldPayment, transaction: ITransaction): Promise<void>;
  /** The oldest first. */
  listPayments(holdId: number, transaction?: ITransaction): Promise<IHoldPayment[]>;
  /** The entry of this transfer for any hold, however its reference was written. */
  findPayment(externalReference: string, transaction: ITransaction): Promise<IHoldPayment | null>;
}

export const HOLD_REPOSITORY = Symbol('HOLD_REPOSITORY');
