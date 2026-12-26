import { Injectable } from '@nestjs/common';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type { IListingReviewRepository } from '../../../application/units/ports/listing-review.repository.interface.js';
import type { IListingReview, INewListingReview } from '../../../domain/units/listing-qc.js';
import { ListingReviewModel } from './listing-review.model.js';
import { optionally } from '../shared/request-queries.js';

@Injectable()
export class SequelizeListingReviewRepository implements IListingReviewRepository {
  async add(review: INewListingReview, transaction: ITransaction): Promise<void> {
    const { buybackRequestId } = review;
    await ListingReviewModel.update(
      { invalidatedAt: new Date(), invalidatedReason: 'superseded' },
      { where: { buybackRequestId, invalidatedAt: null }, ...optionally(transaction) },
    );
    await ListingReviewModel.create({ ...review }, optionally(transaction));
  }

  async findLatest(buybackRequestId: number, transaction?: ITransaction): Promise<IListingReview | null> {
    const row = await ListingReviewModel.findOne({
      where: { buybackRequestId },
      order: [['id', 'DESC']],
      ...optionally(transaction),
    });
    return (
      row && {
        id: row.id as number,
        buybackRequestId,
        productId: row.productId,
        checks: row.checks,
        result: row.result,
        notes: row.notes,
        reviewerUserId: row.reviewerUserId,
        reviewedAt: row.reviewedAt,
        listingDigest: row.listingDigest,
        invalidatedAt: row.invalidatedAt,
        invalidatedReason: row.invalidatedReason,
      }
    );
  }
}
