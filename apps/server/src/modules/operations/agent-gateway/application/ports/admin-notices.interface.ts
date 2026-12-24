import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type { INotice } from '../../domain/agent-request.js';

/** What the admins have to read. The notifications module delivers what is kept here. */
export interface IAdminNotices {
  /** `null` when it was kept; otherwise why not: the same one is kept once a day, and the agent writes 20 a day. */
  add(notice: INotice, transaction: ITransaction): Promise<string | null>;
  /** The same without the limit of a day: what the agent stopped by itself is always told. */
  addProtective(notice: INotice, transaction: ITransaction): Promise<void>;
}

export const ADMIN_NOTICES = Symbol('ADMIN_NOTICES');
