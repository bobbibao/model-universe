import { InvalidRequestError } from '#common/domain/errors.js';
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
  /** What the person allowed when they let the application in. It never grows. */
  readonly scopes: readonly ConnectionScope[];
  /** Those of them somebody took away again, until they give them back. */
  readonly blockedScopes: readonly ConnectionScope[];
  readonly createdAt: Date;
  readonly expiresAt: Date;
  readonly lastUsedAt: Date | null;
  readonly endedAt: Date | null;
}

export type INewConnection = Omit<IConnectionProps, 'id' | 'blockedScopes' | 'lastUsedAt' | 'endedAt'>;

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

  /** What it may do now. */
  get openScopes(): readonly ConnectionScope[] {
    const { scopes, blockedScopes } = this.props;
    return scopes.filter((scope) => !blockedScopes.includes(scope));
  }

  /** What is blocked when only `wanted` stays open: less than the person allowed, or all of it again, never more. */
  blockedBeside(wanted: readonly ConnectionScope[]): ConnectionScope[] {
    const { scopes } = this.props;
    if (wanted.some((scope) => !scopes.includes(scope)))
      throw new InvalidRequestError('Nobody allowed this when the application was connected.', {
        reason: 'CONNECTION_SCOPES',
      });
    const blocked = scopes.filter((scope) => !wanted.includes(scope));
    // Changing something needs to see it.
    const isHalf = blocked.some((scope) => wanted.some((known) => known === scope.replace(/:read$/, ':write')));
    if (isHalf) throw new InvalidRequestError('Who may change an area sees it too.', { reason: 'CONNECTION_SCOPES' });
    return blocked;
  }

  /** `sessionVersion`: of the account now, `null` when it may not sign in there any more. */
  isOpen(sessionVersion: number | null, now: Date): boolean {
    const { createdAt, lastUsedAt, expiresAt, endedAt } = this.props;
    const isInTime = expiresAt > now && daysAfter(lastUsedAt ?? createdAt, MAX_IDLE_DAYS) > now;
    return endedAt === null && isInTime && this.props.sessionVersion === sessionVersion;
  }
}
