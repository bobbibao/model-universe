export type UserRole = 'USER' | 'STAFF' | 'ADMIN';

/** The signed-in person behind a request. */
export interface IActor {
  readonly userId: number;
  readonly role: UserRole;
}
