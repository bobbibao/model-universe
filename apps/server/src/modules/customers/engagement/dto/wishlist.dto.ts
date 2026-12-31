import { z } from 'zod';
import { idSchema } from '#platform/http/request.schema.js';

export const addWishlistItemSchema = z.object({ productId: idSchema });
export type AddWishlistItemDto = z.output<typeof addWishlistItemSchema>;

export const wishlistItemResponseSchema = z.object({ id: z.int(), productId: z.int() });
export type WishlistItemDto = z.output<typeof wishlistItemResponseSchema>;

export const wishlistResponseSchema = z.array(
  wishlistItemResponseSchema.extend({
    createdAt: z.iso.datetime(),
    /** `false`: the product is no longer on sale. It says nothing about the stock. */
    isAvailable: z.boolean(),
    product: z.object({
      /** `null` for goods of the shop, which alone have a member price. */
      partnerId: z.int().nullable(),
      slug: z.string(),
      name: z.string(),
      brandName: z.string(),
      imageUrl: z.string(),
      listPriceVnd: z.int(),
      salePriceVnd: z.int(),
      discountPercent: z.int(),
      stock: z.int(),
    }),
  }),
);
export type WishlistDto = z.output<typeof wishlistResponseSchema>;
