import type { IPage, IPageRequest } from '#common/application/page.interface.js';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';

export interface INewCustomerNotice {
  readonly userId: number;
  readonly kind: string;
  /** The order, reservation, contract or member it is about. */
  readonly entityId: number;
  readonly dedupeKey: string;
  readonly details: Readonly<Record<string, unknown>>;
  /** Without it the notice is kept, but never shown to the customer. */
  readonly isShown: boolean;
}

export interface ICustomerNoticeRecord {
  readonly id: number;
  readonly kind: string;
  readonly entityId: number;
  readonly details: Readonly<Record<string, unknown>>;
  readonly readAt: Date | null;
  readonly createdAt: Date;
}

/** Reads for a customer only what the inbox shows. */
export interface ICustomerNoticeRepository {
  /** Its id, or `null` when the key was told before. */
  add(notice: INewCustomerNotice, transaction: ITransaction): Promise<number | null>;
  /** The latest first. */
  list(
    userId: number,
    filter: IPageRequest & { readonly isRead?: boolean | undefined },
  ): Promise<IPage<ICustomerNoticeRecord>>;
  /** After one id and up to another, the latest first. */
  listBetween(userId: number, after: number, upTo: number, limit: number): Promise<ICustomerNoticeRecord[]>;
  /** 0 without any. */
  latestId(userId: number): Promise<number>;
  countUnread(userId: number): Promise<number>;
  find(id: number, userId: number): Promise<ICustomerNoticeRecord | null>;
  markRead(id: number, at: Date): Promise<void>;
  markAllRead(userId: number, at: Date): Promise<void>;
  /** Also the ones the customer does not see, the first one first. */
  listOfOrder(orderId: number): Promise<ICustomerNoticeRecord[]>;
}

export const CUSTOMER_NOTICE_REPOSITORY = Symbol('CUSTOMER_NOTICE_REPOSITORY');
