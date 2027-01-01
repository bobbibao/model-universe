import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type { IBankPayout, Refund, RefundPurpose, RefundStatus } from '../../domain/refund.entity.js';

export interface IRefundRepository {
  nextId(transaction: ITransaction): Promise<number>;
  add(refund: Refund, transaction: ITransaction): Promise<void>;
  find(id: number, transaction?: ITransaction): Promise<Refund | null>;
  findByRequestKey(requestKey: string, transaction: ITransaction): Promise<Refund | null>;
  /** Of these records, the latest first. */
  listOf(purpose: RefundPurpose, entityIds: readonly number[]): Promise<Refund[]>;
  /** The newest first, only older ones than `before`. */
  list(filter: { readonly before?: number | undefined; readonly limit: number }): Promise<Refund[]>;
  /** The states of every refund of this record, whoever asked for it. */
  listStatuses(purpose: RefundPurpose, entityId: number, transaction: ITransaction): Promise<RefundStatus[]>;
  /** Those of these records that never had a refund, in the same order. */
  withoutRefund(purpose: RefundPurpose, entityIds: readonly number[]): Promise<number[]>;
  /** Approved by the policy, and payOS was not asked yet; the oldest first. */
  listUnsentAutomatic(limit: number): Promise<Refund[]>;
  /** Approved, and payOS was asked; the longest unchecked first. */
  listUnconfirmedPayouts(limit: number): Promise<Refund[]>;
  /** One refund to a paying account is decided at a time, because they share a daily limit. */
  lockRefundsToSource(transaction: ITransaction): Promise<void>;
  /** What the policy approved since then and nobody rejected or took back. */
  automaticVnd(since: Date, transaction: ITransaction): Promise<number>;
  /** The refund, locked until the transaction ends. Every change of a stored refund starts here. */
  lockById(id: number, transaction: ITransaction): Promise<Refund | null>;
  /** What requested and approved refunds of this record already claim. */
  pendingVnd(purpose: RefundPurpose, entityId: number, transaction: ITransaction): Promise<number>;
  /** Whether a refund was completed with this transfer or this report of the provider. */
  isUsed(payout: Pick<IBankPayout, 'externalReference' | 'eventId'>, transaction: ITransaction): Promise<boolean>;
  save(refund: Refund, transaction: ITransaction): Promise<void>;
}

export const REFUND_REPOSITORY = Symbol('REFUND_REPOSITORY');
