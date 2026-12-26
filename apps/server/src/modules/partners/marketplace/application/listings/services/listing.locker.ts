import { Inject, Injectable } from '@nestjs/common';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { ConflictError, NotFoundError } from '#common/domain/errors.js';
import type { Listing } from '../../../domain/listings/listing.entity.js';
import type { Partner } from '../../../domain/partners/partner.entity.js';
import { type IListingRepository, LISTING_REPOSITORY } from '../ports/listing.repository.interface.js';
import { type IPartnerRepository, PARTNER_REPOSITORY } from '../../partners/ports/partner.repository.interface.js';

export interface ILockedListing {
  readonly partner: Partner;
  readonly listing: Listing;
}

/** Seller first, then their listing: limits, moderation and suspension wait for each other. */
@Injectable()
export class ListingLocker {
  constructor(
    @Inject(PARTNER_REPOSITORY) private readonly partners: IPartnerRepository,
    @Inject(LISTING_REPOSITORY) private readonly listings: IListingRepository,
  ) {}

  /** Someone else's listing looks as if it did not exist. Leave `sellerUserId` out for staff. */
  async lock(listingId: number, transaction: ITransaction, sellerUserId?: number): Promise<ILockedListing> {
    const found = await this.listings.find(listingId, transaction);
    const partner = found && (await this.partners.lock({ id: found.props.partnerId }, transaction));
    if (!partner || (sellerUserId !== undefined && partner.props.userId !== sellerUserId)) throw this.notFound();
    const listing = await this.listings.lockById(listingId, transaction);
    if (!listing) throw this.notFound();
    return { partner, listing };
  }

  /** The seller's own profile, for a new listing. */
  async lockSeller(userId: number, transaction: ITransaction): Promise<Partner> {
    const partner = await this.partners.lock({ userId }, transaction);
    this.assertCanSell(partner);
    return partner;
  }

  assertCanSell(partner: Partner | null): asserts partner is Partner {
    if (!partner?.canSell)
      throw new ConflictError('An active verified seller account is required.', {
        reason: 'PARTNER_VERIFICATION_REQUIRED',
      });
  }

  private notFound(): NotFoundError {
    return new NotFoundError('The requested record was not found.');
  }
}
