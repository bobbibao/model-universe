import fs from 'fs';
import path from 'path';
import { Op, Transaction, col, fn } from 'sequelize';
import ReviewModel from '../database/client/models/Review.Model';
import ProductModel, { STOREFRONT_VISIBLE } from '../database/client/models/Product.Model';
import UserModel from '../database/internal/models/User.Model';
import OrderModel from '../database/client/models/Order.Model';
import OrderItemModel from '../database/client/models/OrderItem.Model';
import DatabaseProvider from '../database/Database.Provider';
import LoyaltyService from './LoyaltyService';
import NotificationDispatchService from './NotificationDispatchService';
import FileStorageService, { PUBLIC_UPLOAD_PREFIX } from './FileStorageService';
import { shopPublicUrl } from './marketing/platforms';
import { productPath } from '../../../shared/slug';
import HttpError from '../../../shared/server/utils/HttpError';
import { asTrimmedString, toInteger } from '../../../shared/server/utils/ValidationUtils';
import {
  REVIEW_WINDOW_DAYS,
  reviewDeadline,
  reviewPoints,
  reviewWindowStart,
  type MyReview,
  type PendingReview,
  type ReviewReward,
} from '../../../shared/review-rewards';
import { reviewerName, type PublicReview } from '../../../shared/public-reviews';

const MAX_TITLE_LENGTH = 120;
const MAX_CONTENT_LENGTH = 2000;

const MAX_REVIEW_MEDIA = 6;
const REVIEW_MEDIA_TYPES: Record<string, 'image' | 'video'> = {
  jpg: 'image',
  png: 'image',
  webp: 'image',
  mp4: 'video',
  webm: 'video',
  mov: 'video',
};
const REVIEW_MEDIA_PATH = new RegExp(`^${PUBLIC_UPLOAD_PREFIX}/reviews/([A-Za-z0-9_-]{1,80})\\.([a-z0-9]{2,5})$`);

function reviewFileExists(fileName: string): boolean {
  try {
    return fs.statSync(path.join(FileStorageService.getUploadRoot(), 'reviews', fileName)).isFile();
  } catch {
    return false;
  }
}

// Keeps only photos and videos this shop stored through the review upload: a review cannot show an
// outside address on the product page, or earn the photo bonus, without an uploaded file behind it.
export function cleanReviewMedia(
  input: unknown,
  exists: (fileName: string) => boolean = reviewFileExists,
): { type: 'image' | 'video'; url: string; name?: string }[] {
  if (!Array.isArray(input)) return [];
  const seen = new Set<string>();
  const media: { type: 'image' | 'video'; url: string; name?: string }[] = [];
  for (const item of input as { type?: unknown; url?: unknown; name?: unknown }[]) {
    if (!item || typeof item.url !== 'string') continue;
    const match = REVIEW_MEDIA_PATH.exec(item.url);
    const type = match ? REVIEW_MEDIA_TYPES[match[2]] : undefined;
    if (!match || !type || seen.has(item.url) || !exists(`${match[1]}.${match[2]}`)) continue;
    seen.add(item.url);
    const name = typeof item.name === 'string' ? item.name.trim().slice(0, 150) : '';
    media.push(name ? { type, url: item.url, name } : { type, url: item.url });
    if (media.length >= MAX_REVIEW_MEDIA) break;
  }
  return media;
}

export type RatingDistribution = Record<1 | 2 | 3 | 4 | 5, number>;

// Recomputes the cached average rating and review count of a product.
export const refreshProductRating = async (productId: number, transaction?: Transaction): Promise<void> => {
  const stats = (await ReviewModel.findOne({
    attributes: [
      [fn('AVG', col('rating')), 'average'],
      [fn('COUNT', col('id')), 'total'],
    ],
    where: { productId },
    raw: true,
    transaction,
  })) as unknown as { average: string | null; total: string } | null;
  await ProductModel.update(
    {
      rating: Math.round(Number(stats?.average || 0) * 10) / 10,
      reviewCount: Number(stats?.total || 0),
    },
    { where: { id: productId }, transaction },
  );
};

// Reviews belong to a product's main listing; a unit bought in any of its conditions counts as buying the model.
const reviewedListing = async (productId: number): Promise<{ listingId: number; unitIds: number[] }> => {
  const product = await ProductModel.findByPk(productId, { attributes: ['id', 'parentProductId'] });
  const listingId = product?.parentProductId ?? productId;
  const options = await ProductModel.findAll({ attributes: ['id'], where: { parentProductId: listingId } });
  return { listingId, unitIds: [listingId, ...options.map((option) => option.id)] };
};

export default class ReviewService {
  // Only customers who received the product (a delivered order) can review it, once, within REVIEW_WINDOW_DAYS of the
  // delivery.
  async getEligibility(userId: number, productId: number): Promise<{ canReview: boolean; reason?: string }> {
    const { listingId, unitIds } = await reviewedListing(productId);
    const delivered = await OrderModel.findAll({
      where: { userId, status: 'DELIVERED' },
      attributes: ['id', 'deliveredAt', 'updatedAt'],
      include: [{ model: OrderItemModel, as: 'items', attributes: [], where: { productId: unitIds } }],
    });
    if (!delivered.length)
      return { canReview: false, reason: 'Bạn cần mua và nhận sản phẩm này trước khi đánh giá.' };
    if (await ReviewModel.count({ where: { userId, productId: listingId } })) {
      return { canReview: false, reason: 'Bạn đã đánh giá sản phẩm này.' };
    }
    const start = reviewWindowStart();
    if (!delivered.some((order) => (order.deliveredAt ?? order.updatedAt) >= start))
      return {
        canReview: false,
        reason: `Đã quá ${REVIEW_WINDOW_DAYS} ngày kể từ khi nhận hàng nên không thể đánh giá sản phẩm này nữa.`,
      };
    return { canReview: true };
  }

  // Products the customer received (a delivered order) and has not reviewed yet, newest delivery first, one row per
  // listing. Feeds the post-purchase review prompt and the per-item review buttons in the order history.
  async pending(userId: number, limit = 20): Promise<PendingReview[]> {
    // Only deliveries still inside the review window (an order without its delivery time uses its last change).
    const start = reviewWindowStart();
    const orders = (
      await OrderModel.findAll({
        where: { userId, status: 'DELIVERED' },
        attributes: ['id', 'deliveredAt', 'updatedAt'],
        include: [{ model: OrderItemModel, as: 'items', attributes: ['productId', 'productName', 'imageUrl'] }],
        order: [['id', 'DESC']],
        limit: 50,
      })
    ).filter((order) => (order.deliveredAt ?? order.updatedAt) >= start);
    if (!orders.length) return [];
    const productIds = [
      ...new Set(orders.flatMap((order) => ((order.get('items') as OrderItemModel[]) || []).map((item) => item.productId))),
    ];
    const products = await ProductModel.findAll({
      attributes: ['id', 'parentProductId', 'name', 'imageUrl'],
      where: { id: productIds },
    });
    const listingOf = new Map(products.map((product) => [product.id, product.parentProductId ?? product.id]));
    const listingIds = [...new Set(products.map((product) => product.parentProductId ?? product.id))];
    const listings = await ProductModel.findAll({ attributes: ['id', 'name', 'imageUrl'], where: { id: listingIds } });
    const listingById = new Map(listings.map((listing) => [listing.id, listing]));
    const reviewed = new Set(
      (await ReviewModel.findAll({ attributes: ['productId'], where: { userId, productId: listingIds } })).map(
        (review) => review.productId,
      ),
    );
    const unitsOf = new Map<number, number[]>();
    for (const [unitId, listingId] of listingOf) unitsOf.set(listingId, [...(unitsOf.get(listingId) || []), unitId]);
    const pending: PendingReview[] = [];
    const seen = new Set<number>();
    for (const order of orders) {
      for (const item of (order.get('items') as OrderItemModel[]) || []) {
        const listingId = listingOf.get(item.productId);
        if (!listingId || reviewed.has(listingId) || seen.has(listingId)) continue;
        seen.add(listingId);
        const listing = listingById.get(listingId);
        pending.push({
          productId: listingId,
          productIds: unitsOf.get(listingId) || [listingId],
          productName: item.productName || listing?.name || `#${listingId}`,
          imageUrl: item.imageUrl || listing?.imageUrl || null,
          orderId: order.id,
          deliveredAt: (order.deliveredAt ?? order.updatedAt)?.toISOString?.() ?? null,
          reviewBy: reviewDeadline(order.deliveredAt ?? order.updatedAt).toISOString(),
        });
      }
    }
    return pending.slice(0, limit);
  }

  async create(userId: number, data: Record<string, unknown>): Promise<{ review: ReviewModel; reward: ReviewReward }> {
    const productId = toInteger(data.productId);
    const rating = toInteger(data.rating);
    const title = asTrimmedString(data.title);
    const content = asTrimmedString(data.content);
    const errors: string[] = [];
    if (!productId || !(await ProductModel.count({ where: { id: productId } }))) errors.push('Sản phẩm không hợp lệ.');
    if (!rating || rating < 1 || rating > 5) errors.push('Vui lòng chọn số sao từ 1 đến 5.');
    if (!title) errors.push('Vui lòng nhập tiêu đề đánh giá.');
    if (title.length > MAX_TITLE_LENGTH) errors.push(`Tiêu đề tối đa ${MAX_TITLE_LENGTH} ký tự.`);
    if (content.length > MAX_CONTENT_LENGTH) errors.push(`Nội dung tối đa ${MAX_CONTENT_LENGTH} ký tự.`);
    if (errors.length > 0) throw HttpError.badRequest('Đánh giá chưa hợp lệ.', errors);

    const eligibility = await this.getEligibility(userId, productId as number);
    if (!eligibility.canReview) throw HttpError.forbidden(eligibility.reason);

    const media = cleanReviewMedia(data.media);
    const tags = Array.isArray(data.tags)
      ? (data.tags as string[])
          .map((t) => String(t || '').trim())
          .filter((t) => t.length > 0 && t.length <= 60)
          .slice(0, 10)
      : [];

    const { listingId } = await reviewedListing(productId as number);
    return DatabaseProvider.getInstance().transaction(async (transaction) => {
      const review = await ReviewModel.create(
        {
          productId: listingId,
          userId,
          rating,
          title,
          content: content || null,
          media,
          tags,
        },
        { transaction },
      );
      await refreshProductRating(listingId, transaction);
      const loyalty = new LoyaltyService();
      const entry = await loyalty.awardReviewPoints(
        userId,
        review.id,
        media.length > 0,
        listingId,
        transaction,
      );
      const product = await ProductModel.findByPk(listingId, { attributes: ['id', 'name', 'slug'], transaction });
      await new NotificationDispatchService().alertAdmins(
        {
          kind: 'review_posted',
          orderId: null,
          dedupeKey: `review:${review.id}:posted`,
          title: `${'★'.repeat(rating as number)}${'☆'.repeat(5 - (rating as number))} Đánh giá mới · ${product?.name ?? `#${listingId}`}`,
          content: [title, content ? content.slice(0, 400) : '', media.length ? `${media.length} ảnh/video` : '']
            .filter(Boolean)
            .join('\n'),
          link: product ? { text: 'Xem sản phẩm', url: `${shopPublicUrl()}${productPath(product)}` } : undefined,
        },
        transaction,
      );
      const reward: ReviewReward = {
        points: entry.balanceDelta,
        balance: (await loyalty.balances(userId, transaction)).available,
      };
      return { review, reward };
    });
  }

  async listByProduct(productId: number, limit: number, offset: number) {
    const { rows, count } = await ReviewModel.findAndCountAll({
      where: { productId },
      include: [{ model: UserModel, as: 'user', attributes: ['firstName', 'lastName', 'avatar'] }],
      order: [
        ['createdAt', 'DESC'],
        ['id', 'DESC'],
      ],
      limit,
      offset,
    });
    const reviews = rows.map((review) => {
      const user = review.get('user') as UserModel | undefined;
      return {
        id: review.id,
        rating: review.rating,
        title: review.title,
        content: review.content,
        location: review.location,
        createdAt: review.createdAt,
        author: reviewerName(user ? `${user.lastName ?? ''} ${user.firstName ?? ''}` : null),
        authorAvatar: user?.avatar ?? null,
        media: review.media || [],
        tags: review.tags || [],
      };
    });
    return { rows: reviews, count };
  }

  // The customer's own reviews, newest first, with the model and the points they earned (the "Đã đánh giá" list).
  async mine(userId: number, limit = 50): Promise<MyReview[]> {
    const rows = await ReviewModel.findAll({
      where: { userId },
      order: [
        ['createdAt', 'DESC'],
        ['id', 'DESC'],
      ],
      limit: Math.min(Math.max(limit, 1), 100),
    });
    if (!rows.length) return [];
    const listingIds = [...new Set(rows.map((row) => row.productId))];
    const [listings, units] = await Promise.all([
      ProductModel.findAll({ attributes: ['id', 'name', 'slug', 'imageUrl'], where: { id: listingIds } }),
      ProductModel.findAll({ attributes: ['id', 'parentProductId'], where: { parentProductId: listingIds } }),
    ]);
    const byId = new Map(listings.map((listing) => [listing.id, listing]));
    return rows.map((row) => {
      const listing = byId.get(row.productId);
      const media = (row.media || []).map((item) => ({ type: item.type, url: item.url }));
      return {
        id: row.id,
        productId: row.productId,
        productIds: [row.productId, ...units.filter((unit) => unit.parentProductId === row.productId).map((u) => u.id)],
        productName: listing?.name ?? `#${row.productId}`,
        productSlug: listing?.slug ?? null,
        imageUrl: listing?.imageUrl ?? null,
        rating: row.rating,
        title: row.title,
        content: row.content?.trim() || null,
        media,
        points: reviewPoints(media.length > 0),
        createdAt: row.createdAt.toISOString(),
      };
    });
  }

  // The newest good reviews (4 stars and up) of products still on the storefront: the home page's buyer voices.
  async latestPublic(limit = 8): Promise<PublicReview[]> {
    const rows = await ReviewModel.findAll({
      where: { rating: { [Op.gte]: 4 } },
      include: [{ model: UserModel, as: 'user', attributes: ['firstName', 'lastName'] }],
      order: [
        ['createdAt', 'DESC'],
        ['id', 'DESC'],
      ],
      limit: 40,
    });
    if (!rows.length) return [];
    const products = await ProductModel.findAll({
      attributes: ['id', 'name', 'slug', 'imageUrl', 'brandName'],
      where: { id: [...new Set(rows.map((row) => row.productId))], ...STOREFRONT_VISIBLE },
    });
    const byId = new Map(products.map((product) => [product.id, product]));
    return rows
      .filter((row) => byId.has(row.productId))
      .slice(0, Math.min(Math.max(limit, 1), 20))
      .map((row) => {
        const product = byId.get(row.productId)!;
        const user = row.get('user') as UserModel | undefined;
        return {
          id: row.id,
          rating: row.rating,
          title: row.title,
          content: row.content?.trim() || null,
          tags: row.tags || [],
          createdAt: row.createdAt.toISOString(),
          author: reviewerName(user ? `${user.lastName ?? ''} ${user.firstName ?? ''}` : null),
          product: {
            id: product.id,
            name: product.name,
            slug: product.slug ?? null,
            imageUrl: product.imageUrl ?? null,
            brandName: product.brandName ?? null,
          },
        };
      });
  }

  async getDistribution(productId: number): Promise<RatingDistribution> {
    const rows = (await ReviewModel.findAll({
      attributes: ['rating', [fn('COUNT', col('id')), 'total']],
      where: { productId },
      group: ['rating'],
      raw: true,
    })) as unknown as { rating: number; total: string }[];
    const distribution: RatingDistribution = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    rows.forEach((row) => {
      if (row.rating >= 1 && row.rating <= 5) distribution[row.rating as keyof RatingDistribution] = Number(row.total);
    });
    return distribution;
  }
}
