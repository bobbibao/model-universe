import { z } from 'zod';
import { idSchema, POSTGRES_INTEGER_MAX } from '#platform/http/request.schema.js';

const MAX_PIECES = 100_000;
const MAX_PRODUCTS = 500;
const MAX_GROUPS = 100;
/** As many cards as a page of the shop shows. */
const MAX_CARDS = 100;

const once = <T>(list: readonly T[]): T[] => [...new Set(list)];
const itemType = z.enum(['new', 'preowned']);
const modelKind = z.enum(['kit', 'metal_build']);
const id = z.int().min(1).max(POSTGRES_INTEGER_MAX);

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
  productIds: z.array(id).max(MAX_PRODUCTS).transform(once),
  /** Left out by a client from before the groups: no group. */
  itemTypes: z.array(itemType).max(2).default([]).transform(once),
  modelKinds: z.array(modelKind).max(2).default([]).transform(once),
  brandNames: z.array(z.string().trim().min(1).max(255)).max(MAX_GROUPS).default([]).transform(once),
  categoryIds: z.array(id).max(MAX_GROUPS).default([]).transform(once),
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
  itemTypes: z.array(itemType),
  modelKinds: z.array(modelKind),
  brandNames: z.array(z.string()),
  categoryIds: z.array(z.int()),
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

/** `?ids=1,2,3` */
export const giftedProductsQuerySchema = z.object({
  ids: z
    .string()
    .max(MAX_CARDS * 11)
    .transform((text) => text.split(','))
    .pipe(z.array(z.string().transform(Number).pipe(id)).min(1).max(MAX_CARDS).transform(once)),
});
export type GiftedProductsDto = z.output<typeof giftedProductsQuerySchema>;
export const giftedProductsResponseSchema = z.object({ productIds: z.array(z.int()) });

/** The gifts in a cart or an order. */
export const givenGiftsResponseSchema = z.array(
  z.object({ giftId: z.int(), name: z.string(), imageUrl: z.string().nullable(), quantity: z.int() }),
);
