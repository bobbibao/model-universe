import { Command } from '@nestjs/cqrs';
import type { IFreeShippingReward } from '../../../../domain/rewards/reward.policy.js';

/** Members get exactly these amounts of free shipping for points from now on. What they have already stays. */
export class SaveFreeShippingCommand extends Command<IFreeShippingReward[]> {
  constructor(
    readonly staffUserId: number,
    readonly rewards: readonly IFreeShippingReward[],
  ) {
    super();
  }
}
