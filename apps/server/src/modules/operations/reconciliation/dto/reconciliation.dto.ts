import { z } from 'zod';
import { DIFFERENCE_KINDS } from '../services/difference.finder.js';

export const differencesResponseSchema = z.array(
  z.object({
    kind: z.enum(DIFFERENCE_KINDS),
    /** The order, hold, transfer, refund or product, by the kind. */
    recordId: z.int(),
    productId: z.int().nullable(),
    /** VND, or units of stock. */
    expected: z.int(),
    actual: z.int(),
  }),
);
