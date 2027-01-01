import { reviewDeadline, reviewWindowStart } from '@mu/domain';
import { Injectable } from '@nestjs/common';
import { Op, type Order } from 'sequelize';
import { NotFoundError } from '#common/domain/errors.js';
import { ProductsFacade } from '../../../catalog/products/index.js';
import { OrdersFacade } from '../../../sales/orders/index.js';
import { IdentityFacade } from '../../identity/index.js';
import { LoyaltyFacade } from '../../loyalty/index.js';
import type {
  LatestReviewsDto,
  OwnReviewsDto,
  PendingReviewsDto,
  ProductReviewsDto,
  ProductReviewsQueryDto,
} from '../dto/review.dto.js';
import { ReviewModel } from '../models/review.model.js';

const MAX_PENDING = 20;
const MAX_OWN = 50;
const GOOD_RATING = 4;
/** Enough to fill the home page although some products are no longer sold. */
const LATEST_CANDIDATES = 40;
const LATEST_FIRST: Order = [
  ['createdAt', 'DESC'],
  ['id', 'DESC'],
];
const WITHOUT_ACCOUNT = { name: 'Khách hàng', avatar: null };

const toReview = (row: ReviewModel) => {
  const content = row.content?.trim() ?? '';
  return {
    id: row.id as number,
    rating: row.rating,
    title: row.title,
    content: content === '' ? null : content,
    createdAt: (row.createdAt as Date).toISOString(),
  };
};
const mediaOf = ({ media }: ReviewModel) => (media ?? []).map(({ type, url }) => ({ type, url }));

@Injectable()
export class ReviewListsService {
  constructor(
    private readonly products: ProductsFacade,
    private readonly orders: OrdersFacade,
    private readonly identity: IdentityFacade,
    private readonly loyalty: LoyaltyFacade,
  ) {}

  /** What the customer received lately and did not review yet, a model once, the latest order first. */
  async listPending(userId: number): Promise<PendingReviewsDto> {
    const orders = await this.orders.listDelivered(userId, reviewWindowStart(new Date()));
    const listings = await this.products.findListings(
      orders.flatMap(({ lines }) => lines.map(({ productId }) => productId)),
    );
    const reviewed = await ReviewModel.findAll({
      attributes: ['productId'],
      where: { userId, productId: { [Op.in]: [...listings.values()].map(({ id }) => id) } },
    });
    const isDone = new Set(reviewed.map(({ productId }) => productId));
    const pending: PendingReviewsDto = [];
    for (const { id: orderId, lines, deliveredAt } of orders)
      for (const { productId, productName } of lines) {
        const listing = listings.get(productId);
        if (!listing || isDone.has(listing.id)) continue;
        isDone.add(listing.id);
        pending.push({
          productId: listing.id,
          productIds: [...listing.unitIds],
          productName,
          imageUrl: listing.imageUrl,
          orderId,
          deliveredAt: deliveredAt?.toISOString() ?? null,
          reviewBy: deliveredAt && reviewDeadline(deliveredAt).toISOString(),
        });
      }
    return pending.slice(0, MAX_PENDING);
  }

  async listOwn(userId: number): Promise<OwnReviewsDto> {
    const rows = await ReviewModel.findAll({ where: { userId }, order: LATEST_FIRST, limit: MAX_OWN });
    const [listings, points] = await Promise.all([
      this.products.findListings(rows.map(({ productId }) => productId)),
      this.loyalty.pointsOfReviews(rows.map((row) => row.id as number)),
    ]);
    return rows.flatMap((row) => {
      const listing = listings.get(row.productId);
      if (!listing) return [];
      const media = mediaOf(row);
      return {
        ...toReview(row),
        productId: listing.id,
        productIds: [...listing.unitIds],
        productName: listing.name,
        productSlug: listing.slug,
        imageUrl: listing.imageUrl,
        media,
        points: points.get(row.id as number) ?? 0,
      };
    });
  }

  /** The reviews of the model, for every condition the same. */
  async listOfProduct(id: number, { page, perPage }: ProductReviewsQueryDto): Promise<ProductReviewsDto> {
    const listing = (await this.products.findListings([id])).get(id);
    if (!listing?.isSellable) throw new NotFoundError('The product was not found.');
    const productId = listing.id;
    const { rows, count } = await ReviewModel.findAndCountAll({
      where: { productId },
      order: LATEST_FIRST,
      limit: perPage,
      offset: (page - 1) * perPage,
    });
    const authors = await this.identity.publicAuthorsOf(rows.map(({ userId }) => userId));
    const ratingCounts = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    for (const { rating, count: reviews } of await ReviewModel.count({ where: { productId }, group: ['rating'] }))
      ratingCounts[rating as keyof typeof ratingCounts] = reviews;
    const items = rows.map((row) => {
      const { name: author, avatar: authorAvatar } = authors.get(row.userId) ?? WITHOUT_ACCOUNT;
      const { location, tags } = row;
      return { ...toReview(row), location, author, authorAvatar, media: mediaOf(row), tags: tags ?? [] };
    });
    return { items, page, perPage, total: count, ratingCounts };
  }

  /** Good reviews of what is on sale, for the home page. */
  async listLatest(limit: number): Promise<LatestReviewsDto> {
    const rows = await ReviewModel.findAll({
      where: { rating: { [Op.gte]: GOOD_RATING } },
      order: LATEST_FIRST,
      limit: LATEST_CANDIDATES,
    });
    const listings = await this.products.findListings(rows.map(({ productId }) => productId));
    const shown = rows.filter(({ productId }) => listings.get(productId)?.isSellable).slice(0, limit);
    const authors = await this.identity.publicAuthorsOf(shown.map(({ userId }) => userId));
    return shown.flatMap((row) => {
      const listing = listings.get(row.productId);
      if (!listing) return [];
      const { id, name, slug, imageUrl, brandName } = listing;
      const author = (authors.get(row.userId) ?? WITHOUT_ACCOUNT).name;
      return { ...toReview(row), tags: row.tags ?? [], author, product: { id, name, slug, imageUrl, brandName } };
    });
  }
}
