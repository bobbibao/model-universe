import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import {
  type ISaleCampaignRepository,
  SALE_CAMPAIGN_REPOSITORY,
} from '../../ports/sale-campaign.repository.interface.js';
import { SaleEventPresenter } from '../../services/sale-event.presenter.js';
import type { ISaleEventView } from '../sale-event.view.js';
import { ListSaleEventsQuery } from './list-sale-events.query.js';

@QueryHandler(ListSaleEventsQuery)
export class ListSaleEventsHandler implements IQueryHandler<ListSaleEventsQuery> {
  constructor(
    @Inject(SALE_CAMPAIGN_REPOSITORY) private readonly campaigns: ISaleCampaignRepository,
    private readonly presenter: SaleEventPresenter,
  ) {}

  async execute(): Promise<ISaleEventView[]> {
    const now = new Date();
    const campaigns = await this.campaigns.listRunning(now);
    const events = await Promise.all(campaigns.map((campaign) => this.presenter.present(campaign, now)));
    return events.filter(({ products }) => products.length > 0);
  }
}
