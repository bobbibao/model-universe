import { ForbiddenError } from '#common/domain/errors.js';

/** The rule of the shop so far; only an email that arrives proves an address. */
export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type AccountRole = 'USER' | 'STAFF' | 'ADMIN';

/** What the owner may allow an admin besides the everyday work. */
export const COMMERCE_SCOPES = ['finance', 'compliance'] as const;
export type CommerceScope = (typeof COMMERCE_SCOPES)[number];

export interface IAccountProps {
  readonly id: number;
  readonly email: string;
  readonly firstName: string;
  readonly lastName: string;
  readonly phone: string | null;
  readonly address: string | null;
  readonly gender: 'M' | 'F' | null;
  readonly avatar: string | null;
  readonly role: AccountRole;
  readonly commerceScopes: readonly CommerceScope[];
  readonly isActive: boolean;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

/** A customer, staff member or admin. The password hash is not part of it. */
export class Account {
  private constructor(readonly props: IAccountProps) {}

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

  /** The admin with the configured email address; nobody is when none is configured. */
  isOwner(ownerEmail: string | undefined): boolean {
    return this.props.role === 'ADMIN' && this.props.email === ownerEmail;
  }

  /** The owner holds every scope. */
  grantedScopes(ownerEmail: string | undefined): readonly CommerceScope[] {
    if (this.isOwner(ownerEmail)) return COMMERCE_SCOPES;
    return this.props.role === 'ADMIN' ? this.props.commerceScopes : [];
  }
}
