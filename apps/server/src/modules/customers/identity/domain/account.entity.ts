import { ForbiddenError, InvalidRequestError } from '#common/domain/errors.js';
import type { IContact } from './contact.policy.js';

/** The rule of the shop so far; only an email that arrives proves an address. */
export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const ACCOUNT_ROLES = ['USER', 'STAFF', 'ADMIN'] as const;
export type AccountRole = (typeof ACCOUNT_ROLES)[number];

/** Money and legal matters: every admin has both, nobody else has one. */
const COMMERCE_SCOPES = ['finance', 'compliance'] as const;
/** Where the owner lets a member of staff work, as in `platform/auth`; without any it is the shop. */
const STAFF_AREAS = ['shop', 'ai', 'warehouse', 'warehouse-costs', 'warehouse-counts', 'collaborator'] as const;
export const ACCOUNT_SCOPES = [...COMMERCE_SCOPES, ...STAFF_AREAS] as const;
export type AccountScope = (typeof ACCOUNT_SCOPES)[number];

const SCOPES_OF_ROLE: Readonly<Record<AccountRole, readonly AccountScope[]>> = {
  USER: [],
  STAFF: STAFF_AREAS,
  // Nothing to choose: an admin may do everything.
  ADMIN: [],
};

export interface IAccountProps {
  readonly id: number;
  readonly email: string;
  readonly firstName: string;
  readonly lastName: string;
  readonly phone: string | null;
  readonly address: string | null;
  readonly gender: 'M' | 'F' | null;
  /** A day, `1998-05-20`. */
  readonly birthDate: string | null;
  readonly avatar: string | null;
  readonly role: AccountRole;
  /** Where staff work. */
  readonly commerceScopes: readonly AccountScope[];
  readonly isActive: boolean;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

/** Only the given fields change. */
export interface IProfileChange {
  readonly firstName?: string | undefined;
  readonly lastName?: string | undefined;
  readonly phone?: string | undefined;
  readonly address?: string | undefined;
  readonly gender?: 'M' | 'F' | undefined;
  readonly birthDate?: string | undefined;
}

/** A customer, staff member or admin. The password hash is not part of it. */
export class Account {
  private constructor(private current: IAccountProps) {}

  /** For repositories only. */
  static restore(props: IAccountProps): Account {
    return new Account(props);
  }

  /** Staff and admins may use the admin site. */
  get isBackOffice(): boolean {
    return this.props.role !== 'USER';
  }

  assertBackOffice(): void {
    if (!this.isBackOffice) {
      throw new ForbiddenError('This account may not use the admin site.', { reason: 'BACK_OFFICE_ONLY' });
    }
  }

  get props(): IAccountProps {
    return this.current;
  }

  get isProfileComplete(): boolean {
    const { firstName, lastName, phone, address } = this.current;
    return [firstName, lastName, phone, address].every((field) => field?.trim());
  }

  /** The admin with the configured email address; nobody is when none is configured. */
  isOwner(ownerEmail: string | undefined): boolean {
    return this.props.role === 'ADMIN' && this.props.email === ownerEmail;
  }

  /** There is always one admin whom no other can lock or demote. */
  assertMayBeChangedBy(actorUserId: number, ownerEmail: string | undefined): void {
    this.assertNotOwn(actorUserId);
    if (this.isOwner(ownerEmail))
      throw new ForbiddenError('Nobody changes the role or status of the owner.', { reason: 'OWNER_REQUIRED' });
  }

  /** Only the owner resets their own second factor: nobody locks them out. */
  assertSecondFactorMayBeResetBy(actorUserId: number, ownerEmail: string | undefined): void {
    if (this.isOwner(ownerEmail) && actorUserId !== this.current.id)
      throw new ForbiddenError('Nobody else resets the second factor of the owner.', { reason: 'OWNER_REQUIRED' });
  }

  get grantedScopes(): readonly AccountScope[] {
    const { role, commerceScopes } = this.props;
    if (role === 'ADMIN') return COMMERCE_SCOPES;
    return SCOPES_OF_ROLE[role].filter((scope) => commerceScopes.includes(scope));
  }

  changeProfile({ firstName, lastName, phone, address, gender, birthDate }: IProfileChange): void {
    if ([firstName, lastName, phone, address, gender, birthDate].every((field) => field === undefined))
      throw new InvalidRequestError('Name at least one field to change.', { reason: 'NOTHING_TO_CHANGE' });
    this.current = {
      ...this.current,
      firstName: firstName ?? this.current.firstName,
      lastName: lastName ?? this.current.lastName,
      phone: phone ?? this.current.phone,
      address: address ?? this.current.address,
      gender: gender ?? this.current.gender,
      birthDate: birthDate ?? this.current.birthDate,
    };
  }

  /** Never replaces what a customer entered, and learns nothing about staff. Answers with the fields it filled. */
  fillContact(contact: IContact): readonly (keyof IContact)[] {
    if (this.current.role !== 'USER') return [];
    const empty = (['phone', 'address'] as const).filter((field) => contact[field] && !this.current[field]?.trim());
    for (const field of empty) this.current = { ...this.current, [field]: contact[field] };
    return empty;
  }

  /** The scopes belonged to the old role. `false` when the account has the role already. */
  changeRole(role: AccountRole, actorUserId: number): boolean {
    this.assertNotOwn(actorUserId);
    if (role === this.current.role) return false;
    this.current = { ...this.current, role, commerceScopes: [] };
    return true;
  }

  /**
   * A locked account is refused everywhere at once; its sessions go on when it is unlocked. `false` when nothing changes.
   */
  changeStatus(isActive: boolean, actorUserId: number): boolean {
    this.assertNotOwn(actorUserId);
    if (isActive === this.current.isActive) return false;
    this.current = { ...this.current, isActive };
    return true;
  }

  /** `false` when the account has exactly these scopes already. */
  assignScopes(scopes: readonly AccountScope[]): boolean {
    if (!this.isBackOffice)
      throw new InvalidRequestError('Choose somebody who works at the shop.', { reason: 'NOT_BACK_OFFICE' });
    const offered = SCOPES_OF_ROLE[this.current.role];
    if (scopes.some((scope) => !offered.includes(scope)))
      throw new InvalidRequestError('This role cannot have these scopes.', { reason: 'SCOPE_OF_ANOTHER_ROLE' });
    if (offered.every((scope) => scopes.includes(scope) === this.current.commerceScopes.includes(scope))) return false;
    this.current = { ...this.current, commerceScopes: offered.filter((scope) => scopes.includes(scope)) };
    return true;
  }

  private assertNotOwn(actorUserId: number): void {
    if (actorUserId === this.current.id)
      throw new InvalidRequestError('You cannot change the role or status of your own account.', {
        reason: 'OWN_ACCOUNT',
      });
  }
}
