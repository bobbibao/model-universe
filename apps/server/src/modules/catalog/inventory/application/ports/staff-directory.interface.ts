export interface IStaffDirectory {
  /** What to call these people, by user id. */
  namesOf(userIds: readonly number[]): Promise<ReadonlyMap<number, string>>;
}

export const STAFF_DIRECTORY = Symbol('STAFF_DIRECTORY');
