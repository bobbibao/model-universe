import type { Account } from '../../domain/account.entity.js';
import type { SessionAudience } from '../../domain/session.policy.js';

export interface INewSession {
  readonly tokenHash: string;
  readonly audience: SessionAudience;
  readonly userId: number;
  /** The account's when the password was checked: a password reset at the same moment still ends this session. */
  readonly sessionVersion: number;
  readonly expiresAt: Date;
}

export interface ISessionRepository {
  add(session: INewSession): Promise<void>;
  /** The active account behind a session that is neither expired nor ended. */
  findAccount(tokenHash: string, audience: SessionAudience): Promise<Account | null>;
  remove(tokenHash: string): Promise<void>;
  removeExpired(): Promise<void>;
}

export const SESSION_REPOSITORY = Symbol('SESSION_REPOSITORY');
