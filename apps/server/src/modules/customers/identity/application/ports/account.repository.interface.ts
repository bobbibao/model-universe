import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type { Account, IAccountProps } from '../../domain/account.entity.js';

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
}

export interface IAccountRepository {
  /** `email` is lower-case. */
  findCredentials(email: string): Promise<ICredentials | null>;
  findCredentialsById(id: number): Promise<ICredentials | null>;
  /** A new customer; `null` when the email address has an account. */
  add(account: INewAccount, transaction: ITransaction): Promise<Account | null>;
  changePassword(id: number, passwordHash: string): Promise<void>;
  /** Also ends every session of the account; `false` when it is locked or gone. */
  resetPassword(email: string, passwordHash: string, transaction: ITransaction): Promise<boolean>;
  /** Stays locked until the transaction ends. */
  lockById(id: number, transaction: ITransaction): Promise<Account | null>;
  /** The profile, role, scopes and status of a locked account; answers with the stored account. */
  save(account: Account, transaction: ITransaction): Promise<Account>;
  endSessions(id: number, transaction: ITransaction): Promise<void>;
}

export const ACCOUNT_REPOSITORY = Symbol('ACCOUNT_REPOSITORY');
