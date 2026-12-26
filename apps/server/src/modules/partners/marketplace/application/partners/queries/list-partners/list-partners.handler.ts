import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { type IListingRepository, LISTING_REPOSITORY } from '../../../listings/ports/listing.repository.interface.js';
import { type IPartnerRepository, PARTNER_REPOSITORY } from '../../ports/partner.repository.interface.js';
import { toPartnerSummary } from '../partner.view.js';
import { type IPartnerQueue, ListPartnersQuery } from './list-partners.query.js';

const PAGE_SIZE = 30;

@QueryHandler(ListPartnersQuery)
export class ListPartnersHandler implements IQueryHandler<ListPartnersQuery> {
  constructor(
    @Inject(PARTNER_REPOSITORY) private readonly partners: IPartnerRepository,
    @Inject(LISTING_REPOSITORY) private readonly listings: IListingRepository,
  ) {}

  async execute({ filter }: ListPartnersQuery): Promise<IPartnerQueue> {
    const { partners, count } = await this.partners.list({ ...filter, limit: PAGE_SIZE });
    return {
      rows: partners.map(toPartnerSummary),
      count,
      listings: await this.listings.countByStatus(partners.map(({ props }) => props.id)),
      summary: await this.partners.countByStatus(),
    };
  }
}
