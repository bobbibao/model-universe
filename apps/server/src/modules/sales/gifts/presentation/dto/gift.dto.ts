import { z } from 'zod';
import { idSchema, POSTGRES_INTEGER_MAX } from '#platform/http/request.schema.js';

const MAX_PIECES = 100_000;
const MAX_PRODUCTS = 500;

/** Uploaded to the shop, or on the web. */
const pictureUrl = z
  .string()
  .trim()
  .max(500)
  .regex(/^(\/uploads\/|https?:\/\/[^\s/])/, 'Choose an uploaded picture or a web address.');

export const giftTermsSchema = z.object({
  name: z.string().trim().min(1).max(80),
  imageUrl: pictureUrl.nullable(),
  minOrderVnd: z.int().min(0).max(POSTGRES_INTEGER_MAX),
  productIds: z
    .array(z.int().min(1).max(POSTGRES_INTEGER_MAX))
    .max(MAX_PRODUCTS)
    .transform((ids) => [...new Set(ids)]),
  isPerItem: z.boolean(),
  isActive: z.boolean(),
});
export type GiftTermsDto = z.output<typeof giftTermsSchema>;

export const newGiftSchema = giftTermsSchema.extend({ stock: z.int().min(0).max(MAX_PIECES) });
export type NewGiftDto = z.output<typeof newGiftSchema>;

export const giftStockSchema = z.object({
  change: z
    .int()
    .min(-MAX_PIECES)
    .max(MAX_PIECES)
    .refine((change) => change !== 0, 'Say how many pieces came in or were lost.'),
});
export type GiftStockDto = z.output<typeof giftStockSchema>;

export const giftResponseSchema = z.object({
  id: z.int(),
  name: z.string(),
  imageUrl: z.string().nullable(),
  minOrderVnd: z.int(),
  productIds: z.array(z.int()),
  isPerItem: z.boolean(),
  isActive: z.boolean(),
  stock: z.int(),
  givenCount: z.int(),
});
export const giftsResponseSchema = z.array(
  giftResponseSchema.extend({
    products: z.array(z.object({ id: z.int(), name: z.string(), imageUrl: z.string() })),
  }),
);

export const productGiftsQuerySchema = z.object({ productId: idSchema });
export type ProductGiftsDto = z.output<typeof productGiftsQuerySchema>;
export const productGiftsResponseSchema = z.array(
  giftResponseSchema.pick({ id: true, name: true, imageUrl: true, minOrderVnd: true, isPerItem: true }),
);

/** The gifts in a cart or an order. */
export const givenGiftsResponseSchema = z.array(
  z.object({ giftId: z.int(), name: z.string(), imageUrl: z.string().nullable(), quantity: z.int() }),
);
