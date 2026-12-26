import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type { IListingReview, INewListingReview } from '../../../domain/units/listing-qc.js';

export interface IListingReviewRepository {
  /** Takes the place of every earlier review of the same unit. */
  add(review: INewListingReview, transaction: ITransaction): Promise<void>;
  findLatest(buybackRequestId: number, transaction?: ITransaction): Promise<IListingReview | null>;
}

export const LISTING_REVIEW_REPOSITORY = Symbol('LISTING_REVIEW_REPOSITORY');
