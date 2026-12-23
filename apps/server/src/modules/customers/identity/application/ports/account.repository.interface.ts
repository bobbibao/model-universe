import type { Account } from '../../domain/account.entity.js';

export interface ICredentials {
  readonly account: Account;
  readonly passwordHash: string;
  /** Raised to end every session of the account at once. */
  readonly sessionVersion: number;
}

export interface IAccountRepository {
  /** `email` is lower-case. */
  findCredentials(email: string): Promise<ICredentials | null>;
}

export const ACCOUNT_REPOSITORY = Symbol('ACCOUNT_REPOSITORY');
