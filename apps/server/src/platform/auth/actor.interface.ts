type UserRole = 'USER' | 'STAFF' | 'ADMIN';

/** What the owner allows an admin besides the everyday work; the owner has every scope. */
export type AdminScope = 'finance' | 'compliance';

/**
 * Where the owner lets a member of staff work; without any it is the shop. The warehouse of loose parts is one, and what
 * its parts cost and correcting its stock are given apart; a collaborator only prepares parts.
 */
export const STAFF_AREAS = ['shop', 'ai', 'warehouse', 'warehouse-costs', 'warehouse-counts', 'collaborator'] as const;
export type StaffArea = (typeof STAFF_AREAS)[number];

/** The signed-in person behind a request. */
export interface IActor {
  readonly userId: number;
  readonly role: UserRole;
  /** The shop owner, signed in at the admin site; an admin with every scope is not the owner. Left out: no. */
  readonly isOwner?: boolean;
  /** Entered the password again a moment ago, for actions that ask for it. Left out: no. */
  readonly hasStepUp?: boolean;
  /** Of an admin the scopes, of staff the areas. Left out: none. */
  readonly scopes?: readonly (AdminScope | StaffArea)[];
}
