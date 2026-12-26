import { Inject, Injectable } from '@nestjs/common';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { ConflictError } from '#common/domain/errors.js';
import { isReviewValid } from '../../../domain/units/listing-qc.js';
import { TradeProductsFacade } from '../../../../../catalog/products/index.js';
import {
  type IListingReviewRepository,
  LISTING_REVIEW_REPOSITORY,
} from '../ports/listing-review.repository.interface.js';

/** The review of a unit counts only while the product is exactly as it was reviewed. */
@Injectable()
export class ListingReviewChecker {
  constructor(
    @Inject(LISTING_REVIEW_REPOSITORY) private readonly reviews: IListingReviewRepository,
    private readonly products: TradeProductsFacade,
  ) {}

  async isPassed(buybackRequestId: number, productId: number, transaction?: ITransaction): Promise<boolean> {
    const review = await this.reviews.findLatest(buybackRequestId, transaction);
    return isReviewValid(review, productId, await this.products.listingDigest(productId, transaction));
  }

  async assertPassed(buybackRequestId: number, productId: number, transaction: ITransaction): Promise<void> {
    if (!(await this.isPassed(buybackRequestId, productId, transaction)))
      throw new ConflictError('Pass the review of exactly this listing first.', { reason: 'QC_REQUIRED' });
  }
}
