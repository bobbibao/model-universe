import { ConflictError, InvalidRequestError } from '#common/domain/errors.js';
import { type IListingContent, listingValueVnd } from '../listings/listing.entity.js';
import type { ISellerLimits } from './partner.entity.js';

type Offer = Pick<IListingContent, 'priceVnd' | 'stock'>;

/** `otherListings`: what the seller offers besides this one; hidden listings do not count. */
export const assertMayOffer = (limits: ISellerLimits, offer: Offer, otherListings: number): void => {
  if (listingValueVnd(offer) > limits.maxListingValueVnd)
    throw new InvalidRequestError('The entire listing value exceeds the reviewed seller limit.', {
      reason: 'PARTNER_LIMIT_EXCEEDED',
    });
  if (otherListings >= limits.maxListings)
    throw new ConflictError('The reviewed active-listing limit has been reached.', {
      reason: 'PARTNER_LIMIT_EXCEEDED',
    });
};

/** The limits may be lower than when the listing was written. `openListings` includes this one. */
export const assertStillWithinLimits = (limits: ISellerLimits, offer: Offer, openListings: number): void => {
  if (listingValueVnd(offer) > limits.maxListingValueVnd || openListings > limits.maxListings)
    throw new ConflictError('The current reviewed seller limits no longer allow this listing.', {
      reason: 'PARTNER_LIMIT_EXCEEDED',
    });
};
