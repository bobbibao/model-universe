import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type { Account, AccountRole, IAccountProps } from '../../domain/account.entity.js';

export interface ICredentials {
  readonly account: Account;
  readonly passwordHash: string;
  /** Raised to end every session of the account at once. */
  readonly sessionVersion: number;
}

export interface INewAccount extends Pick<
  IAccountProps,
  'email' | 'firstName' | 'lastName' | 'gender' | 'phone' | 'address'
> {
  readonly passwordHash: string;
  /** Left out: a customer. */
  readonly role?: AccountRole;
}

export interface IAccountRepository {
  /** `email` is lower-case. */
  findCredentials(email: string): Promise<ICredentials | null>;
  findCredentialsById(id: number): Promise<ICredentials | null>;
  /** `null` when the email address has an account. */
  add(account: INewAccount, transaction: ITransaction): Promise<Account | null>;
  hasAdmin(): Promise<boolean>;
  endSessions(id: number, transaction: ITransaction): Promise<void>;
  changePassword(id: number, passwordHash: string): Promise<void>;
  /** Also ends every session of the account; `false` when it is locked or gone. */
  resetPassword(email: string, passwordHash: string, transaction: ITransaction): Promise<boolean>;
}

export const ACCOUNT_REPOSITORY = Symbol('ACCOUNT_REPOSITORY');
