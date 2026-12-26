import type { Mission } from '../../../domain/missions/mission.policy.js';

/** What a member did, kept by other modules. */
export interface IMissionRecords {
  /** The missions done by now, whether they gave their points or not. */
  listDone(userId: number): Promise<ReadonlySet<Mission>>;
}

export const MISSION_RECORDS = Symbol('MISSION_RECORDS');
