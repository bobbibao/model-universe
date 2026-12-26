import { Command } from '@nestjs/cqrs';
import type { Mission } from '../../../../domain/missions/mission.policy.js';
export interface IMissionResult {
  readonly mission: Mission;
  readonly points: number;
}

/** Points for something the member did, once. */
export class ClaimMissionCommand extends Command<IMissionResult> {
  constructor(
    readonly userId: number,
    readonly mission: string,
  ) {
    super();
  }
}
