import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type { IPublicAuthor } from '../../domain/public-author.policy.js';
import type { Account, AccountRole } from '../../domain/account.entity.js';
import type { SessionAudience } from '../../domain/session.policy.js';

export const ACCOUNT_SORTS = ['id', 'email', 'firstName', 'lastName', 'createdAt'] as const;

/** Accounts that match everything that is given. */
export interface IAccountFilter {
  /** A part of the email address, phone or name; names in either order, with or without Vietnamese marks. */
  readonly search?: string | undefined;
  readonly roles?: readonly AccountRole[] | undefined;
  readonly isActive?: boolean | undefined;
  readonly createdSince?: Date | undefined;
  readonly ids?: readonly number[] | undefined;
}

export interface IAccountPageRequest {
  readonly sort: (typeof ACCOUNT_SORTS)[number];
  readonly direction: 'asc' | 'desc';
  /** From 1. */
  readonly page: number;
  readonly perPage: number;
}

export interface IPage<T> {
  readonly items: readonly T[];
  readonly page: number;
  readonly perPage: number;
  readonly total: number;
}

/** How staff recognise and reach somebody. */
export interface IAccountContact {
  /** The email address of somebody without a name. */
  readonly name: string;
  readonly email: string;
  readonly phone: string | null;
  readonly isActive: boolean;
}

/** Reads many accounts, for the admin site. */
export interface IAdminContact {
  readonly id: number;
  readonly email: string;
}

export interface IAccountDirectory {
  search(filter: IAccountFilter, page: IAccountPageRequest): Promise<IPage<Account>>;
  count(filter: IAccountFilter): Promise<number>;
  /** By id; an unknown id is missing. */
  contactsOf(userIds: readonly number[], transaction?: ITransaction): Promise<ReadonlyMap<number, IAccountContact>>;
  /** By id; an unknown id is missing, and somebody without a name has the email address instead. */
  namesOf(userIds: readonly number[]): Promise<ReadonlyMap<number, string>>;
  /** How everybody may see these people, by id; an unknown id is missing. */
  publicAuthorsOf(userIds: readonly number[]): Promise<ReadonlyMap<number, IPublicAuthor>>;
  /** Whether this person signs in with Google. */
  isGoogleLinked(userId: number): Promise<boolean>;
  findEmail(userId: number, transaction?: ITransaction): Promise<string | null>;
  /** The code of a member, as typed while signing up; it can name nobody. */
  findSignUpCode(userId: number): Promise<string | null>;
  /** The accounts with this in their email address. */
  listIdsByEmail(part: string): Promise<number[]>;
  /** Raised by whatever ends the sessions of an account; `null` for an account that may not sign in there. */
  findSessionVersion(userId: number, audience: SessionAudience): Promise<number | null>;
  /** Of every active admin, the owner included. */
  listAdmins(transaction?: ITransaction): Promise<IAdminContact[]>;
}

export const ACCOUNT_DIRECTORY = Symbol('ACCOUNT_DIRECTORY');
