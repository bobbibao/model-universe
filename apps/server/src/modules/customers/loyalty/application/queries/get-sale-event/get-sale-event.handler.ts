import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { NotFoundError } from '#common/domain/errors.js';
import {
  type ISaleCampaignRepository,
  SALE_CAMPAIGN_REPOSITORY,
} from '../../ports/sale-campaign.repository.interface.js';
import { SaleEventPresenter } from '../../services/sale-event.presenter.js';
import type { ISaleEventView } from '../sale-event.view.js';
import { GetSaleEventQuery } from './get-sale-event.query.js';

@QueryHandler(GetSaleEventQuery)
export class GetSaleEventHandler implements IQueryHandler<GetSaleEventQuery> {
  constructor(
    @Inject(SALE_CAMPAIGN_REPOSITORY) private readonly campaigns: ISaleCampaignRepository,
    private readonly presenter: SaleEventPresenter,
  ) {}

  async execute({ eventId }: GetSaleEventQuery): Promise<ISaleEventView> {
    const campaign = await this.campaigns.find(eventId);
    if (!campaign) throw new NotFoundError('The sale was not found.');
    return this.presenter.present(campaign, new Date());
  }
}
