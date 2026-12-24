import { z } from 'zod';
import { idSchema, pageQueryFields } from '#platform/http/request.schema.js';

const MAX_MEDIA = 6;
const MAX_TAGS = 10;
const stars = z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5)]);

export const postReviewSchema = z.object({
  /** Any condition of the model the customer received. */
  productId: idSchema,
  rating: stars,
  title: z.string().trim().min(1).max(120),
  content: z.string().trim().max(2000).default(''),
  /** What the customer uploaded with the purpose `review`. */
  fileIds: z.array(idSchema).max(MAX_MEDIA).default([]),
  tags: z.array(z.string().trim().min(1).max(60)).max(MAX_TAGS).default([]),
});
export type PostReviewDto = z.output<typeof postReviewSchema>;

const mediaSchema = z.array(z.object({ type: z.enum(['image', 'video']), url: z.string() }));

export const postedReviewResponseSchema = z.object({
  id: z.int(),
  /** What the review earned, and what the member can spend now. */
  points: z.int(),
  balance: z.int(),
});
export type PostedReviewDto = z.output<typeof postedReviewResponseSchema>;

export const reviewEligibilityResponseSchema = z.object({
  canReview: z.boolean(),
  /** Why not. */
  reason: z.enum(['NOT_RECEIVED', 'ALREADY_REVIEWED', 'WINDOW_CLOSED']).nullable(),
});
export type ReviewEligibilityDto = z.output<typeof reviewEligibilityResponseSchema>;

export const pendingReviewsResponseSchema = z.array(
  z.object({
    productId: z.int(),
    /** The products of the model, to match the lines of an order. */
    productIds: z.array(z.int()),
    productName: z.string(),
    imageUrl: z.string(),
    orderId: z.int(),
    deliveredAt: z.iso.datetime().nullable(),
    /** The last moment for a review. */
    reviewBy: z.iso.datetime().nullable(),
  }),
);
export type PendingReviewsDto = z.output<typeof pendingReviewsResponseSchema>;

const reviewFields = {
  id: z.int(),
  rating: stars,
  title: z.string(),
  content: z.string().nullable(),
  createdAt: z.iso.datetime(),
};

export const ownReviewsResponseSchema = z.array(
  z.object({
    ...reviewFields,
    productId: z.int(),
    productIds: z.array(z.int()),
    productName: z.string(),
    productSlug: z.string(),
    imageUrl: z.string(),
    media: mediaSchema,
    points: z.int(),
  }),
);
export type OwnReviewsDto = z.output<typeof ownReviewsResponseSchema>;

export const productReviewsQuerySchema = z.object({ ...pageQueryFields, perPage: pageQueryFields.perPage.default(3) });
export type ProductReviewsQueryDto = z.output<typeof productReviewsQuerySchema>;

export const productReviewsResponseSchema = z.object({
  items: z.array(
    z.object({
      ...reviewFields,
      location: z.string().nullable(),
      /** The given name and the initial of the family. */
      author: z.string(),
      authorAvatar: z.string().nullable(),
      media: mediaSchema,
      tags: z.array(z.string()),
    }),
  ),
  page: z.int(),
  perPage: z.int(),
  total: z.int(),
  /** How many reviews gave this many stars. */
  ratingCounts: z.object({ 1: z.int(), 2: z.int(), 3: z.int(), 4: z.int(), 5: z.int() }),
});
export type ProductReviewsDto = z.output<typeof productReviewsResponseSchema>;

export const latestReviewsQuerySchema = z.object({ limit: z.coerce.number().int().min(1).max(20).default(8) });
export type LatestReviewsQueryDto = z.output<typeof latestReviewsQuerySchema>;

export const latestReviewsResponseSchema = z.array(
  z.object({
    ...reviewFields,
    tags: z.array(z.string()),
    author: z.string(),
    product: z.object({
      id: z.int(),
      name: z.string(),
      slug: z.string(),
      imageUrl: z.string(),
      brandName: z.string(),
    }),
  }),
);
export type LatestReviewsDto = z.output<typeof latestReviewsResponseSchema>;
