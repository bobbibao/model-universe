import { Command } from '@nestjs/cqrs';
import type { IStoppedAds } from '../../../ads/commands/pause-ads/pause-ads.command.js';

export interface IEndedCampaign extends IStoppedAds {
  readonly endedCoupons: number;
  readonly endedDiscounts: number;
}

/**
 * An admin ends a campaign now and for good: its codes and discounts stop, and its ads give back what they did not
 * spend. Always allowed, and safe to repeat.
 */
export class EndCampaignCommand extends Command<IEndedCampaign> {
  constructor(
    readonly campaignRef: string,
    readonly byUserId: number,
  ) {
    super();
  }
}
