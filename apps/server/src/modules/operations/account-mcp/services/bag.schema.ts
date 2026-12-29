import { MEETING_SLOTS } from '@mu/domain';
import { z } from 'zod';
import { idSchema } from '#platform/http/request.schema.js';

const MAX_CODE = 64;
const code = (what: string) =>
  z.string().trim().min(1).max(MAX_CODE).optional().describe(`${what} Leave it out for the one that saves the most.`);

/** What somebody wants to buy, and how they get it. */
export const bagSchema = z.object({
  items: z
    .array(z.object({ productId: idSchema.describe('From search_products.'), quantity: z.int().min(1).max(100) }))
    .min(1)
    .max(100),
  addressId: idSchema
    .optional()
    .describe('Where a carrier brings the goods: an address of the person, which price_cart lists.'),
  visit: z
    .object({ date: z.iso.date().describe('In Vietnam, such as 2027-01-15.'), slot: z.enum(MEETING_SLOTS) })
    .optional()
    .describe('When the person fetches the goods at the shop, instead of an address.'),
  couponCode: code('A voucher for the goods.'),
  freeshipCode: code('A voucher for the delivery.'),
});
export type Bag = z.output<typeof bagSchema>;

const vnd = z.int();

/** What of the answers of the site is about a bag; the rest is left out. */
export const addressesSchema = z.array(
  z.object({
    id: z.int(),
    label: z.string(),
    shipping: z.object({
      recipientName: z.string(),
      phone: z.string(),
      address: z.string(),
      ward: z.string().nullish(),
      district: z.string().nullish(),
      city: z.string(),
    }),
    /** With the codes of the carriers. */
    delivery: z.looseObject({}).nullish(),
  }),
);
export type SavedAddress = z.output<typeof addressesSchema>[number];

export const deliverySchema = z.object({
  feeVnd: vnd,
  carrier: z.object({ carrierName: z.string(), estimatedDelivery: z.string().nullable() }).nullable(),
});

export const vouchersSchema = z.object({
  bestCode: z.string().nullable(),
  bestFreeshipCode: z.string().nullable(),
  options: z.array(
    z.object({ code: z.string(), title: z.string(), refusal: z.string().nullable(), missingVnd: vnd.nullish() }),
  ),
});

export const quoteSchema = z.object({
  quote: z.object({ id: z.string() }).nullable(),
  lines: z.array(
    z.object({
      productId: z.int(),
      quantity: z.int(),
      status: z.string(),
      availableStock: z.int(),
      lineTotalVnd: vnd,
      product: z.object({ name: z.string(), condition: z.string(), salePriceVnd: vnd }).nullable(),
    }),
  ),
  subtotalVnd: vnd,
  discountVnd: vnd,
  totalVnd: vnd,
  shippingDiscountVnd: vnd,
  depositVnd: vnd,
  isOnlinePayment: z.boolean(),
  couponCode: z.string().nullable(),
  freeshipCode: z.string().nullable(),
  earnedPoints: z.int(),
  hasIssues: z.boolean(),
});
