import { reviewWindowStart } from '@mu/domain';
import { Inject, Injectable } from '@nestjs/common';
import { EVENT_PUBLISHER, type IEventPublisher } from '#common/application/events/event-publisher.interface.js';
import { type ITransaction, type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { ConflictError, NotFoundError } from '#common/domain/errors.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import { reviewPostedEvent } from '#events/engagement.events.js';
import { MediaFacade } from '../../../catalog/media/index.js';
import { type IListing, ProductsFacade } from '../../../catalog/products/index.js';
import { OrdersFacade } from '../../../sales/orders/index.js';
import { LoyaltyFacade } from '../../loyalty/index.js';
import type { PostedReviewDto, PostReviewDto, ReviewEligibilityDto } from '../dto/review.dto.js';
import { ReviewModel } from '../models/review.model.js';

const REFUSALS = {
  NOT_RECEIVED: 'Only somebody who received the product can review it.',
  ALREADY_REVIEWED: 'You reviewed this product already.',
  WINDOW_CLOSED: 'The time to review this product is over.',
} as const;

/** Customers review a model they received, once, and earn points for it. */
@Injectable()
export class ReviewsService {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(EVENT_PUBLISHER) private readonly events: IEventPublisher,
    private readonly products: ProductsFacade,
    private readonly orders: OrdersFacade,
    private readonly media: MediaFacade,
    private readonly loyalty: LoyaltyFacade,
  ) {}

  async eligibility(userId: number, productId: number): Promise<ReviewEligibilityDto> {
    const reason = await this.refusal(userId, await this.listingOf(productId));
    return { canReview: reason === null, reason };
  }

  /** One transaction: the review, the rating of the product and the points. */
  async post(userId: number, review: PostReviewDto): Promise<PostedReviewDto> {
    const { productId, rating, title, fileIds, tags } = review;
    const content = review.content === '' ? null : review.content;
    const listing = await this.listingOf(productId);
    const reason = await this.refusal(userId, listing);
    if (reason) throw new ConflictError(REFUSALS[reason], { reason });
    return this.unitOfWork.run(async (transaction) => {
      // One review after the other: a customer has only one, and the rating counts them all.
      await this.products.lockSaleItems([listing.id], transaction);
      if (await this.hasReviewed(userId, listing.id, transaction))
        throw new ConflictError(REFUSALS.ALREADY_REVIEWED, { reason: 'ALREADY_REVIEWED' });

      const inTransaction = { transaction: toSequelizeTransaction(transaction) };
      const row = await ReviewModel.create(
        { userId, productId: listing.id, rating, title, content, tags, media: [] },
        inTransaction,
      );
      const reviewId = row.id as number;
      const files = await this.media.attach(fileIds, { purpose: 'review', recordId: reviewId }, userId, transaction);
      const media = files.map((file) => {
        const { url, kind } = this.media.publicAddressOf(file);
        return { type: kind, url };
      });
      if (media.length > 0) await row.update({ media }, inTransaction);
      await this.products.saveRating(listing.id, await this.ratingOf(listing.id, transaction), transaction);

      const forPoints = { reviewId, productId: listing.id, hasMedia: media.length > 0 };
      const reward = await this.loyalty.rewardReview(userId, forPoints, transaction);
      const about = { reviewId, listingId: listing.id, productName: listing.name, mediaCount: media.length };
      await this.events.publish([reviewPostedEvent.of({ ...about, rating, title, content })], { transaction });
      return { id: reviewId, ...reward };
    });
  }

  private async listingOf(productId: number): Promise<IListing> {
    const listing = (await this.products.findListings([productId])).get(productId);
    if (!listing) throw new NotFoundError('The product was not found.');
    return listing;
  }

  private async refusal(userId: number, { id, unitIds }: IListing): Promise<ReviewEligibilityDto['reason']> {
    const units = new Set(unitIds);
    const hasReceived = async (since: Date) =>
      (await this.orders.listDelivered(userId, since)).some(({ lines }) =>
        lines.some(({ productId }) => units.has(productId)),
      );
    const isInTime = await hasReceived(reviewWindowStart(new Date()));
    if (!isInTime && !(await hasReceived(new Date(0)))) return 'NOT_RECEIVED';
    if (await this.hasReviewed(userId, id)) return 'ALREADY_REVIEWED';
    return isInTime ? null : 'WINDOW_CLOSED';
  }

  private async hasReviewed(userId: number, productId: number, transaction?: ITransaction): Promise<boolean> {
    const mine = { where: { userId, productId } };
    const inTransaction = transaction ? { transaction: toSequelizeTransaction(transaction) } : {};
    return (await ReviewModel.count({ ...mine, ...inTransaction })) > 0;
  }

  private async ratingOf(productId: number, transaction: ITransaction) {
    const all = { where: { productId }, transaction: toSequelizeTransaction(transaction) };
    const reviewCount = await ReviewModel.count(all);
    const total = await ReviewModel.sum('rating', all);
    return { rating: Math.round((total / reviewCount) * 10) / 10, reviewCount };
  }
}
