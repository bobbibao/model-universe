import { Query } from '@nestjs/cqrs';
import type { IPageRequest } from '#common/application/page.interface.js';
import type { ICampaignPage } from '../../marketing-overview.interface.js';

export class ListAgentCampaignsQuery extends Query<ICampaignPage> {
  constructor(readonly page: IPageRequest) {
    super();
  }
}
