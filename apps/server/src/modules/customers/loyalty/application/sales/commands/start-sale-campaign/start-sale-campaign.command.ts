import { Command } from '@nestjs/cqrs';
import type { ISaleCampaign } from '../../../../domain/sales/sale-campaign.policy.js';

export interface ISalePlan {
  readonly title: string;
  readonly description: string;
  readonly percent: number;
  readonly startsAt: Date;
  readonly endsAt: Date;
  readonly productIds: readonly number[];
}

/** One discount on some goods for some time. The same `requestKey` starts it once. */
export class StartSaleCampaignCommand extends Command<ISaleCampaign> {
  constructor(
    readonly staffUserId: number,
    readonly requestKey: string,
    readonly plan: ISalePlan,
  ) {
    super();
  }
}
