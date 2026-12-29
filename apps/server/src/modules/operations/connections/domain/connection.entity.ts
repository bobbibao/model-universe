import type { Audience, ConnectionScope } from './connection-scope.js';

/** A connection is for a while: whoever still wants it allows it again. */
export const MAX_DAYS = 90;
/** One nobody uses ends sooner. */
export const MAX_IDLE_DAYS = 30;
const DAY_MS = 86_400_000;
const daysAfter = (date: Date, days: number): Date => new Date(date.getTime() + days * DAY_MS);

/** `revoked`: the application gave it back, or somebody showed a code or token a second time, which a thief does. */
export type ConnectionEnd = 'withdrawn' | 'revoked';

export interface IConnectionProps {
  readonly id: number;
  /** What the sign-in calls it; every token of the connection names it. */
  readonly grantId: string;
  readonly audience: Audience;
  readonly userId: number;
  /** Of the account when it allowed the connection. A new role, password or authenticator app raises it. */
  readonly sessionVersion: number;
  readonly clientId: string;
  readonly returnHost: string;
  readonly scopes: readonly ConnectionScope[];
  readonly createdAt: Date;
  readonly expiresAt: Date;
  readonly lastUsedAt: Date | null;
  readonly endedAt: Date | null;
}

export type INewConnection = Omit<IConnectionProps, 'id' | 'lastUsedAt' | 'endedAt'>;

type AllowedConnection = Omit<INewConnection, 'createdAt' | 'expiresAt'>;

/** The access of one application in the name of one person. */
export class Connection {
  private constructor(readonly props: IConnectionProps) {}

  static allow(allowed: AllowedConnection, now: Date): INewConnection {
    if (allowed.scopes.length === 0) throw new RangeError('A connection needs a scope.');
    return { ...allowed, createdAt: now, expiresAt: daysAfter(now, MAX_DAYS) };
  }

  /** For repositories only. */
  static restore(props: IConnectionProps): Connection {
    return new Connection(props);
  }

  /** `sessionVersion`: of the account now, `null` when it may not sign in there any more. */
  isOpen(sessionVersion: number | null, now: Date): boolean {
    const { createdAt, lastUsedAt, expiresAt, endedAt } = this.props;
    const isInTime = expiresAt > now && daysAfter(lastUsedAt ?? createdAt, MAX_IDLE_DAYS) > now;
    return endedAt === null && isInTime && this.props.sessionVersion === sessionVersion;
  }
}
