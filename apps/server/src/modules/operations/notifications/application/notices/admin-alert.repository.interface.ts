import type { IPage, IPageRequest } from '#common/application/page.interface.js';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type { AlertKind, AlertStatus } from '../../domain/alert.policy.js';

export interface INewAdminAlert {
  readonly kind: AlertKind;
  readonly orderId: number | null;
  readonly dedupeKey: string;
  readonly title: string;
  readonly content: string;
  /** Where it is handled, when its key does not say it. */
  readonly page: string | null;
}

export interface IAdminAlert extends INewAdminAlert {
  readonly id: number;
  readonly status: AlertStatus;
  readonly resolvedByUserId: number | null;
  readonly createdAt: Date;
}

export type SeenAlerts = { readonly alertIds: readonly number[] } | { readonly upToId: number };

export interface IAdminAlertRepository {
  /** Its id, or `null` when the key was told before. */
  add(alert: INewAdminAlert, transaction: ITransaction): Promise<number | null>;
  listOfKind(kind: AlertKind, transaction: ITransaction): Promise<IAdminAlert[]>;
  /** One that is open again is news to everybody. */
  update(
    id: number,
    change: Partial<Pick<IAdminAlert, 'title' | 'content' | 'status' | 'resolvedByUserId'>>,
    transaction: ITransaction,
  ): Promise<void>;
  /** The latest first. */
  list(
    filter: IPageRequest & {
      readonly status?: AlertStatus | undefined;
      readonly kinds?: readonly AlertKind[] | undefined;
    },
  ): Promise<IPage<IAdminAlert>>;
  /** After one id and up to another, the first one first. */
  listBetween(kinds: readonly AlertKind[], after: number, upTo: number, limit: number): Promise<IAdminAlert[]>;
  /** The first one first. */
  listOfOrder(orderId: number): Promise<IAdminAlert[]>;
  /** 0 without any. */
  latestId(kinds: readonly AlertKind[]): Promise<number>;
  /** The open ones this person has not looked at, the latest first. */
  listUnseen(userId: number, kinds: readonly AlertKind[], limit: number): Promise<IAdminAlert[]>;
  countUnseen(userId: number, kinds: readonly AlertKind[]): Promise<number>;
  /** Which of these the person has looked at. */
  seenAmong(userId: number, ids: readonly number[]): Promise<ReadonlySet<number>>;
  /** The person looked at these, or at every open one up to an id. */
  markSeen(userId: number, seen: SeenAlerts): Promise<void>;
  countOpen(kinds: readonly AlertKind[]): Promise<number>;
  /** Without the kinds that have none. */
  countOpenByKind(kinds: readonly AlertKind[]): Promise<ReadonlyMap<AlertKind, number>>;
  /** Settles the open ones whose work is done; how many. */
  settleFinished(): Promise<number>;
  /** Settles it unless somebody did before; `null` when there is no such alert. */
  resolve(id: number, actorUserId: number): Promise<IAdminAlert | null>;
}

export const ADMIN_ALERT_REPOSITORY = Symbol('ADMIN_ALERT_REPOSITORY');
