import type { IPage, IPageRequest } from '#common/application/page.interface.js';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type { NoticeSeverity } from '../../../domain/deliveries/delivery.policy.js';

export interface INewAdminNotice {
  readonly subject: string;
  readonly message: string;
  readonly severity: NoticeSeverity;
  readonly dedupeKey: string | null;
  /** To how many addresses and groups it goes; 0 when it is only shown. */
  readonly recipients: number;
}

export interface IAdminNoticeRecord {
  readonly id: number;
  readonly subject: string;
  readonly message: string;
  readonly severity: NoticeSeverity;
  readonly createdAt: Date;
}

export interface IAdminNoticeRepository {
  /** The keys of the notices that were sent since then. Two notices at the same moment count each other. */
  lockSentKeys(since: Date, transaction: ITransaction): Promise<(string | null)[]>;
  add(notice: INewAdminNotice, transaction: ITransaction): Promise<number>;
  /** The latest first. */
  list(page: IPageRequest): Promise<IPage<IAdminNoticeRecord>>;
}

export const ADMIN_NOTICE_REPOSITORY = Symbol('ADMIN_NOTICE_REPOSITORY');
