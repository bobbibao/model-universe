import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { type IListingRepository, LISTING_REPOSITORY } from '../../ports/listing.repository.interface.js';
import { type IPartnerRepository, PARTNER_REPOSITORY } from '../../../partners/ports/partner.repository.interface.js';
import { toListingSummary } from '../listing.view.js';
import { type IListingList, ListListingsQuery } from './list-listings.query.js';

const PAGE_SIZE = 30;

@QueryHandler(ListListingsQuery)
export class ListListingsHandler implements IQueryHandler<ListListingsQuery> {
  constructor(
    @Inject(LISTING_REPOSITORY) private readonly listings: IListingRepository,
    @Inject(PARTNER_REPOSITORY) private readonly partners: IPartnerRepository,
  ) {}

  execute({ offset, sellerUserId }: ListListingsQuery): Promise<IListingList> {
    return sellerUserId === undefined ? this.listAll(offset) : this.listOwn(offset, sellerUserId);
  }

  private async listOwn(offset: number, userId: number): Promise<IListingList> {
    const partner = await this.partners.find({ userId });
    if (!partner) return { rows: [], count: 0 };
    const { listings, count } = await this.listings.list({ partnerId: partner.props.id, offset, limit: PAGE_SIZE });
    return { rows: listings.map(toListingSummary), count };
  }

  private async listAll(offset: number): Promise<IListingList> {
    const { listings, count } = await this.listings.list({ offset, limit: PAGE_SIZE });
    const partnerIds = [...new Set(listings.map(({ props }) => props.partnerId))];
    const sellers = await this.partners.listByIds(partnerIds);
    const names = new Map(sellers.map(({ props }) => [props.id, props.application.displayName]));
    const rows = listings.map((listing) => ({
      ...toListingSummary(listing),
      partnerName: names.get(listing.props.partnerId) ?? null,
    }));
    return { rows, count };
  }
}
