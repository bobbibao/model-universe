import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type { ICheckIn } from '../../domain/points/daily-games.policy.js';
import type { ILedgerEntry, INewLedgerEntry, IOrderLedgerEntry } from '../../domain/points/ledger-entry.js';
import type { ILedgerTotals } from '../../domain/points/member-balances.js';

export interface IFriendsBrought {
  readonly friends: number;
  readonly points: number;
}

export interface IPointLedger {
  /** Every point the member ever earned, less those of returned goods; the tier follows them. */
  lifetimePoints(userId: number, transaction?: ITransaction): Promise<number>;
  /** The points the member can spend. */
  availablePoints(userId: number, transaction?: ITransaction): Promise<number>;
  totals(userId: number): Promise<ILedgerTotals>;
  /** The latest first. */
  listLatest(userId: number, limit: number): Promise<ILedgerEntry[]>;
  /** Points that came by themselves or from staff since then, the latest first. */
  listGained(userId: number, since: Date, limit: number): Promise<ILedgerEntry[]>;
  lastCheckIn(userId: number, transaction?: ITransaction): Promise<ICheckIn | null>;
  /** Which of these sources the ledger has. */
  listExisting(sourceReferences: readonly string[]): Promise<ReadonlySet<string>>;
  /** The points each of these sources gave; one that gave none is missing. */
  pointsFrom(sourceReferences: readonly string[]): Promise<ReadonlyMap<string, number>>;
  /** The friends this member got points for. */
  friendsBrought(userId: number, since?: Date, transaction?: ITransaction): Promise<IFriendsBrought>;
  find(sourceReference: string, transaction: ITransaction): Promise<ILedgerEntry | null>;
  /** Nobody else changes the points of the member until the transaction ends. */
  lockMember(userId: number, transaction: ITransaction): Promise<void>;
  /** The points the member got, or lost again, for this order. */
  listOrderEntries(userId: number, orderId: number, transaction: ITransaction): Promise<IOrderLedgerEntry[]>;
  /** `false`, and nothing written, when the ledger has this source already. */
  add(entry: INewLedgerEntry, transaction: ITransaction): Promise<boolean>;
}

export const POINT_LEDGER = Symbol('POINT_LEDGER');
