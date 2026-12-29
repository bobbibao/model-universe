import { z } from 'zod';
import { personal } from '#platform/http/personal.js';
import { pageQueryFields, periodQueryFields, POSTGRES_INTEGER_MAX } from '#platform/http/request.schema.js';
import { expenseResponseSchema } from './expense.dto.js';
import { MAX_COST_VND } from '../policies/expense.policy.js';

const MAX_SEARCH_LENGTH = 100;
const MAX_NOTE_LENGTH = 1000;

export const searchOrdersSchema = z.object({
  ...pageQueryFields,
  ...periodQueryFields,
  /** An order number or a part of the recipient's name. */
  q: z.string().trim().max(MAX_SEARCH_LENGTH).default(''),
});
export type SearchOrdersDto = z.output<typeof searchOrdersSchema>;

export const reviewOrderSchema = z
  .object({
    /** Of the review the admin saw; 0 when there was none. */
    expectedVersion: z.int().min(0),
    items: z.array(
      z.object({
        orderItemId: z.int().min(1).max(POSTGRES_INTEGER_MAX),
        /** What the shop paid for one unit; `null` while nobody knows. 0 means that it cost nothing. */
        unitCostVnd: z.int().min(0).max(MAX_COST_VND).nullable(),
      }),
    ),
    /** Every cost of this order is known and recorded: its profit can be reported. */
    costsReviewed: z.boolean(),
    note: z.string().trim().min(1).max(MAX_NOTE_LENGTH),
  })
  .refine(({ items, costsReviewed }) => !costsReviewed || items.every(({ unitCostVnd }) => unitCostVnd !== null), {
    path: ['costsReviewed'],
    error: 'Enter the cost of every line first.',
  });
export type ReviewOrderDto = z.output<typeof reviewOrderSchema>;

export const orderReviewResponseSchema = z.object({
  version: z.int(),
  items: z.array(z.object({ orderItemId: z.int(), unitCostVnd: z.int().nullable() })),
  costsReviewed: z.boolean(),
  note: z.string(),
  reviewedByUserId: z.int(),
  createdAt: z.iso.datetime(),
});
export type OrderReviewDto = z.output<typeof orderReviewResponseSchema>;

const bookedOrderResponseSchema = z.object({
  id: z.int(),
  status: z.enum(['PROCESSING', 'SHIPPED', 'DELIVERED', 'CANCELLED']),
  salesChannel: z.enum(['WEBSITE', 'COUNTER', 'ASSISTED']),
  recipientName: personal(z.string()),
  subtotalVnd: z.int(),
  discountVnd: z.int(),
  shippingFeeVnd: z.int(),
  shippingDiscountVnd: z.int(),
  taxVnd: z.int(),
  totalVnd: z.int(),
  createdAt: z.iso.datetime(),
  deliveredAt: z.iso.datetime().nullable(),
  items: z.array(
    z.object({
      id: z.int(),
      productId: z.int(),
      productName: z.string(),
      quantity: z.int(),
      unitPriceVnd: z.int(),
      partnerId: z.int().nullable(),
    }),
  ),
  /** The latest; `null` before the first. */
  review: orderReviewResponseSchema.nullable(),
});
export const bookedOrderPageResponseSchema = z.object({
  items: z.array(bookedOrderResponseSchema),
  page: z.int(),
  perPage: z.int(),
  total: z.int(),
});

export const bookedOrderDetailResponseSchema = bookedOrderResponseSchema.extend({
  expenses: z.array(expenseResponseSchema),
  /** Every version, the newest first. */
  reviews: z.array(orderReviewResponseSchema),
  shipments: z.array(z.object({ trackingNumber: z.string().nullable(), shippingFeeVnd: z.int(), status: z.string() })),
});
