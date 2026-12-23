export type AccountRole = 'USER' | 'STAFF' | 'ADMIN';

/** What the owner may allow an admin besides the everyday work. */
export const COMMERCE_SCOPES = ['finance', 'compliance'] as const;
export type CommerceScope = (typeof COMMERCE_SCOPES)[number];

/** A customer, staff member or admin, without the password hash. */
export interface IAccount {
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

/** The owner is the admin with the configured email address and holds every scope. */
export const grantedScopes = (
  { email, role, commerceScopes }: IAccount,
  ownerEmail: string | undefined,
): readonly CommerceScope[] => {
  if (role !== 'ADMIN') return [];
  return email === ownerEmail ? COMMERCE_SCOPES : commerceScopes;
};
