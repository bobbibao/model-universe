import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type { CommerceScope } from '../../domain/account.entity.js';

export interface IScopeChange {
  readonly userId: number;
  readonly scopes: readonly CommerceScope[];
  readonly previousScopes: readonly CommerceScope[];
  readonly assignedByUserId: number;
  readonly reason: string;
}

/** Who gave which admin which scopes, and why; entries are only added. The policies module will keep it. */
export interface IScopeHistory {
  /** The account stays locked in this transaction, so its entries are numbered one after the other. */
  add(change: IScopeChange, transaction: ITransaction): Promise<void>;
}

export const SCOPE_HISTORY = Symbol('SCOPE_HISTORY');
