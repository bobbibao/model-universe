/** One line of the points ledger, which nobody changes or deletes. */
export interface INewLedgerEntry {
  readonly userId: number;
  readonly actorUserId: number;
  /** Unique: the same reason never gives points twice. */
  readonly sourceReference: string;
  readonly kind: 'earn' | 'reverse' | 'redeem' | 'adjust' | 'historical' | 'checkin' | 'wheel' | 'mission';
  /** Points to spend. */
  readonly balanceDelta: number;
  /** Points that count for the tier. */
  readonly lifetimeDelta: number;
  readonly usedDelta: number;
  readonly policyVersion: number;
  /** Shown to the member. */
  readonly reason: string;
  readonly details: Readonly<Record<string, unknown>>;
}

/** An entry as the ledger has it. */
export interface ILedgerEntry extends INewLedgerEntry {
  readonly id: number;
  readonly createdAt: Date;
}

export type IOrderLedgerEntry = Pick<INewLedgerEntry, 'sourceReference' | 'lifetimeDelta' | 'details'>;
