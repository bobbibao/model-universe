import type { ITransaction } from './unit-of-work.interface.js';

/** Something a person did that must be provable later. */
export interface IAuditEntry {
  readonly actorUserId: number;
  /** `<module>.<action>`. */
  readonly action: string;
  readonly entityType: string;
  /** A record of another program can have a name instead of a number. */
  readonly entityId: number | string;
  /** The facts, without account numbers, phone numbers or addresses. */
  readonly details: object;
}

/** Append-only and chained: the database refuses to change or delete an entry. */
export interface IAuditLog {
  /** Commits with the change. Record it last: everybody who writes the log waits until this transaction ends. */
  record(entry: IAuditEntry, transaction: ITransaction): Promise<void>;
}

export const AUDIT_LOG = Symbol('AUDIT_LOG');
