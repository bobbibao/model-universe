import { Command } from '@nestjs/cqrs';
import type { IRedemption } from '../../../../domain/rewards/redemption.entity.js';

/** Exchanges points for a voucher or a gift. The same request key again answers with the same reward. */
export class RedeemRewardCommand extends Command<IRedemption> {
  constructor(
    readonly userId: number,
    readonly rewardKey: string,
    readonly requestKey: string,
  ) {
    super();
  }
}
