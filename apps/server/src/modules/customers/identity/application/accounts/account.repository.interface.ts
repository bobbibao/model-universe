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
  readonly birthDate?: string | undefined;
  readonly referralCode?: string | undefined;
  readonly passwordHash: string;
  /** Left out: a customer. */
  readonly role?: AccountRole;
  /** Of a customer who signed up with Google. */
  readonly googleSubject?: string;
}

export interface IAccountRepository {
  /** `email` is lower-case. */
  findCredentials(email: string): Promise<ICredentials | null>;
  findCredentialsById(id: number): Promise<ICredentials | null>;
  findCredentialsByGoogleSubject(googleSubject: string): Promise<ICredentials | null>;
  /** `null` when the email address or the Google identity has an account. */
  add(account: INewAccount, transaction: ITransaction): Promise<Account | null>;
  /** Changes nothing when the account has a Google identity already. */
  linkGoogleSubject(id: number, googleSubject: string): Promise<void>;
  hasAdmin(): Promise<boolean>;
  endSessions(id: number, transaction: ITransaction): Promise<void>;
  changePassword(id: number, passwordHash: string, transaction: ITransaction): Promise<void>;
  /** Also ends every session of the account; `false` when it is locked or gone. */
  resetPassword(email: string, passwordHash: string, transaction: ITransaction): Promise<boolean>;
  /** Stays locked until the transaction ends. */
  lockById(id: number, transaction: ITransaction): Promise<Account | null>;
  /** The profile, role, scopes and status of a locked account; answers with the stored account. */
  save(account: Account, transaction: ITransaction): Promise<Account>;
}

export const ACCOUNT_REPOSITORY = Symbol('ACCOUNT_REPOSITORY');
