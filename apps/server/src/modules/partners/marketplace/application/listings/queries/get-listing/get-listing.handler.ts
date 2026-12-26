import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { NotFoundError } from '#common/domain/errors.js';
import {
  type IListingPhotoRepository,
  LISTING_PHOTO_REPOSITORY,
} from '../../ports/listing-photo.repository.interface.js';
import { type IListingRepository, LISTING_REPOSITORY } from '../../ports/listing.repository.interface.js';
import { type IPartnerRepository, PARTNER_REPOSITORY } from '../../../partners/ports/partner.repository.interface.js';
import { type IListingView, toListingSeller, visibleListing } from '../listing.view.js';
import { GetListingQuery } from './get-listing.query.js';
import { IdentityFacade } from '../../../../../../customers/identity/index.js';

@QueryHandler(GetListingQuery)
export class GetListingHandler implements IQueryHandler<GetListingQuery> {
  constructor(
    @Inject(LISTING_REPOSITORY) private readonly listings: IListingRepository,
    @Inject(PARTNER_REPOSITORY) private readonly partners: IPartnerRepository,
    @Inject(LISTING_PHOTO_REPOSITORY) private readonly photos: IListingPhotoRepository,
    private readonly identity: IdentityFacade,
  ) {}

  async execute({ listingId, sellerUserId }: GetListingQuery): Promise<IListingView> {
    const listing = await this.listings.find(listingId);
    const partner = listing && (await this.partners.find({ id: listing.props.partnerId }));
    if (!partner || (sellerUserId !== undefined && partner.props.userId !== sellerUserId))
      throw new NotFoundError('The requested record was not found.');
    const urls = [listing.props.imageUrl, ...(await this.listings.listGallery(listingId))];
    return {
      ...visibleListing(listing),
      photos: await this.photos.listByUrl(urls),
      events: await this.listings.listEvents(listingId),
      ...(sellerUserId === undefined && {
        seller: toListingSeller(partner, await this.identity.findContact(partner.props.userId)),
      }),
    };
  }
}
