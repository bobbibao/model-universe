import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type { IBankPayout, Refund, RefundPurpose } from '../../domain/refund.js';

export interface IRefundRepository {
  nextId(transaction: ITransaction): Promise<number>;
  add(refund: Refund, transaction: ITransaction): Promise<void>;
  find(id: number): Promise<Refund | null>;
  findByRequestKey(requestKey: string, transaction: ITransaction): Promise<Refund | null>;
  /** The newest first, only older ones than `before`. */
  list(filter: { readonly before?: number | undefined; readonly limit: number }): Promise<Refund[]>;
  /** The refund, locked until the transaction ends. Every change of a stored refund starts here. */
  lockById(id: number, transaction: ITransaction): Promise<Refund | null>;
  /** What requested and approved refunds of this record already claim. */
  pendingVnd(purpose: RefundPurpose, entityId: number, transaction: ITransaction): Promise<number>;
  /** Whether a refund was completed with this transfer or this report of the provider. */
  isUsed(payout: Pick<IBankPayout, 'externalReference' | 'eventId'>, transaction: ITransaction): Promise<boolean>;
  save(refund: Refund, transaction: ITransaction): Promise<void>;
}

export const REFUND_REPOSITORY = Symbol('REFUND_REPOSITORY');
