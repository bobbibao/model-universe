export const USER_ROLES = ['USER', 'STAFF', 'ADMIN'] as const;
export type UserRole = (typeof USER_ROLES)[number];

/** The signed-in person behind a request. */
export interface IActor {
  readonly userId: number;
  readonly role: UserRole;
}
