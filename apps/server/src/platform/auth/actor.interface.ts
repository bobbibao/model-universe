type UserRole = 'USER' | 'STAFF' | 'ADMIN';

/** What the owner allows an admin besides the everyday work; the owner has every scope. */
export type AdminScope = 'finance' | 'compliance';

/** The signed-in person behind a request. */
export interface IActor {
  readonly userId: number;
  readonly role: UserRole;
  /** The shop owner, signed in at the admin site; an admin with every scope is not the owner. Left out: no. */
  readonly isOwner?: boolean;
  /** Left out: none. */
  readonly scopes?: readonly AdminScope[];
}
