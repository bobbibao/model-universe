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

  /** The owner is the admin with the configured email address and holds every scope. */
  grantedScopes(ownerEmail: string | undefined): readonly CommerceScope[] {
    const { role, email, commerceScopes } = this.props;
    if (role !== 'ADMIN') return [];
    return email === ownerEmail ? COMMERCE_SCOPES : commerceScopes;
  }
}
