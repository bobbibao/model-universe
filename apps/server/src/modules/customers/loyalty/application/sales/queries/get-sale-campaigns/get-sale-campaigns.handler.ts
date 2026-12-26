import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { DEFAULT_WEEKLY_RULE } from '../../../../domain/sales/sale-campaign.policy.js';
import {
  type ISaleCampaignRepository,
  SALE_CAMPAIGN_REPOSITORY,
} from '../../ports/sale-campaign.repository.interface.js';
import { GetSaleCampaignsQuery, type ISaleCampaignsView } from './get-sale-campaigns.query.js';

@QueryHandler(GetSaleCampaignsQuery)
export class GetSaleCampaignsHandler implements IQueryHandler<GetSaleCampaignsQuery> {
  constructor(@Inject(SALE_CAMPAIGN_REPOSITORY) private readonly campaigns: ISaleCampaignRepository) {}

  async execute(): Promise<ISaleCampaignsView> {
    const [campaigns, saved] = await Promise.all([this.campaigns.listLatest(100), this.campaigns.findWeeklyRule()]);
    return { campaigns, weeklyRule: saved?.rule ?? DEFAULT_WEEKLY_RULE };
  }
}
