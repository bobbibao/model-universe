import { Command } from '@nestjs/cqrs';
import type { ISaleCampaign } from '../../../../domain/sales/sale-campaign.policy.js';

/** Ends the discounts of a campaign at once. Safe to repeat. */
export class CancelSaleCampaignCommand extends Command<ISaleCampaign> {
  constructor(
    readonly campaignId: number,
    readonly staffUserId: number,
  ) {
    super();
  }
}
