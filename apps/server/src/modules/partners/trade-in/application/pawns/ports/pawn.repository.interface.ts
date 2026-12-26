import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type { IDisposalEntry } from '../../../domain/pawns/pawn-disposal.policy.js';
import type { PawnFlowKind } from '../../../domain/pawns/pawn-interest.policy.js';
import type { IPawnPayment, Pawn } from '../../../domain/pawns/pawn.entity.js';
import type { INewRequestEvent, IRequestEvent } from '../../shared/ports/request-event.interface.js';

export type PawnPaymentKind = Extract<
  PawnFlowKind,
  'disbursement' | 'redemption' | 'extension_credit' | 'credit_refund'
>;

export interface INewPawnPayment extends Omit<IPawnPayment, 'createdAt' | 'extensionRequestId' | 'sourceKey'> {
  readonly pawnContractId: number;
  readonly actorUserId: number;
  readonly kind: PawnPaymentKind;
  /** As on the bank statement, upper-case. */
  readonly externalReference: string;
  readonly reason: string;
  /** Which extension or refund it belongs to. */
  readonly metadata: Readonly<Record<string, unknown>>;
}

export interface IRecordedPawnPayment extends Omit<INewPawnPayment, 'metadata'> {
  readonly id: number;
  readonly extensionRequestId: string | null;
  readonly createdAt: Date;
}

export interface INewDisposalEntry extends Omit<IDisposalEntry, 'id' | 'createdAt'> {
  readonly pawnContractId: number;
  readonly actorUserId: number;
  readonly reason: string;
}

export interface IRecordedDisposalEntry extends IDisposalEntry {
  readonly pawnContractId: number;
}

export interface IPawnRepository {
  nextId(transaction: ITransaction): Promise<number>;
  /** Requests with the same key wait for each other, also before the first row exists. */
  findByKey(userId: number, requestKey: string, transaction: ITransaction): Promise<Pawn | null>;
  add(pawn: Pawn, transaction: ITransaction): Promise<void>;
  find(id: number): Promise<Pawn | null>;
  lock(id: number, transaction: ITransaction): Promise<Pawn | null>;
  /** `ConflictError` when another contract has the same contract or custody reference. */
  save(pawn: Pawn, transaction: ITransaction): Promise<void>;
  /** The newest first, of one customer or of everybody. */
  list(userId?: number): Promise<Pawn[]>;
  /** Running contracts that are due before this moment. */
  listDue(before: Date): Promise<number[]>;
  /** Whether one of these products is a unit whose contract ended with its disposal. */
  hasDisposedUnit(productIds: readonly number[], transaction: ITransaction): Promise<boolean>;
  addEvent(event: INewRequestEvent, transaction: ITransaction): Promise<void>;
  /** The oldest first. */
  listEvents(id: number, transaction?: ITransaction): Promise<IRequestEvent[]>;
  /** The files the customer signed earlier disposal statements with. */
  listSignatureIds(id: number, transaction: ITransaction): Promise<number[]>;
  addPayment(payment: INewPawnPayment, transaction: ITransaction): Promise<void>;
  /** The oldest first. */
  listPayments(id: number, transaction?: ITransaction): Promise<IRecordedPawnPayment[]>;
  findPayment(externalReference: string, transaction: ITransaction): Promise<IRecordedPawnPayment | null>;
  addDisposalEntry(entry: INewDisposalEntry, transaction: ITransaction): Promise<void>;
  /** The oldest first. */
  listDisposalEntries(id: number, transaction?: ITransaction): Promise<IRecordedDisposalEntry[]>;
  findDisposalEntry(externalReference: string, transaction: ITransaction): Promise<IRecordedDisposalEntry | null>;
}

export const PAWN_REPOSITORY = Symbol('PAWN_REPOSITORY');
