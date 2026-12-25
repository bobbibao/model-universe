import { z } from 'zod';

export const followRestockSchema = z.object({ isActive: z.boolean() });
export type FollowRestockDto = z.output<typeof followRestockSchema>;

export const restockResponseSchema = z.object({ productId: z.int(), isActive: z.boolean() });
export type RestockDto = z.output<typeof restockResponseSchema>;

export const restocksResponseSchema = z.array(
  restockResponseSchema.extend({
    /** When the customer was told that the goods are back. */
    notifiedAt: z.iso.datetime().nullable(),
    /** `null` when the product is no longer on sale. */
    product: z.object({ slug: z.string(), name: z.string(), stock: z.int() }).nullable(),
  }),
);
export type RestocksDto = z.output<typeof restocksResponseSchema>;
