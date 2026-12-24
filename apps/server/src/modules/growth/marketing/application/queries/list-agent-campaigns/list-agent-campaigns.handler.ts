import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import {
  type ICampaignPage,
  type IMarketingOverview,
  MARKETING_OVERVIEW,
} from '../../ports/marketing-overview.interface.js';
import { ListAgentCampaignsQuery } from './list-agent-campaigns.query.js';

@QueryHandler(ListAgentCampaignsQuery)
export class ListAgentCampaignsHandler implements IQueryHandler<ListAgentCampaignsQuery> {
  constructor(@Inject(MARKETING_OVERVIEW) private readonly overview: IMarketingOverview) {}

  execute({ page }: ListAgentCampaignsQuery): Promise<ICampaignPage> {
    return this.overview.listAgentCampaigns(page, new Date());
  }
}
