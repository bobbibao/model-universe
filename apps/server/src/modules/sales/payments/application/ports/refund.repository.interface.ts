import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type { IBankPayout, Refund } from '../../domain/refund.js';

export interface IRefundRepository {
  find(id: number): Promise<Refund | null>;
  /** The refund, locked until the transaction ends. Every change of a stored refund starts here. */
  lockById(id: number, transaction: ITransaction): Promise<Refund | null>;
  /** Whether a refund was completed with this transfer or this report of the provider. */
  isUsed(payout: Pick<IBankPayout, 'externalReference' | 'eventId'>, transaction: ITransaction): Promise<boolean>;
  save(refund: Refund, transaction: ITransaction): Promise<void>;
}

export const REFUND_REPOSITORY = Symbol('REFUND_REPOSITORY');
