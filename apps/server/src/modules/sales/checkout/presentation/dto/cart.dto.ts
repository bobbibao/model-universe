import { z } from 'zod';
import { idSchema, POSTGRES_INTEGER_MAX } from '#platform/http/request.schema.js';
import { deliveryAddressSchema } from '../../../../customers/profile/index.js';
import { givenGiftsResponseSchema } from '../../../gifts/index.js';
import { MAX_CART_LINES, MAX_LINE_QUANTITY } from '../../domain/cart.js';

export const couponCodeSchema = z
  .string()
  .trim()
  .max(64)
  .nullish()
  .transform((code) => (code === '' ? null : (code ?? null)));

export const cartItemsSchema = z
  .array(z.object({ productId: idSchema, quantity: z.int().min(1).max(MAX_LINE_QUANTITY) }))
  .max(MAX_CART_LINES);

export const quoteCartSchema = z.object({
  items: cartItemsSchema,
  couponCode: couponCodeSchema,
  freeshipCode: couponCodeSchema,
  /** The fee the page shows for the delivery; an order computes its own. */
  shippingFeeVnd: z.int().min(0).max(POSTGRES_INTEGER_MAX).default(0),
  /** A courier brings the goods and collects the rest: the deposit then covers what a courier may not collect. */
  isCourierDelivery: z.boolean().default(false),
});
export type QuoteCartDto = z.output<typeof quoteCartSchema>;

export const quoteDeliverySchema = z.object({ items: cartItemsSchema.min(1), address: deliveryAddressSchema });
export type QuoteDeliveryDto = z.output<typeof quoteDeliverySchema>;

const carrierQuote = z.object({
  carrierId: z.int(),
  carrierName: z.string(),
  shipmentFeeVnd: z.int(),
  insuranceFeeVnd: z.int(),
  feeVnd: z.int(),
  estimatedPickup: z.string().nullable(),
  estimatedDelivery: z.string().nullable(),
});
export const deliveryResponseSchema = z.object({
  feeVnd: z.int(),
  carrier: carrierQuote.nullable(),
  options: z.array(carrierQuote),
  source: z.enum(['superai', 'estimate']),
  parcels: z.int(),
});

const refusal = z
  .enum(['SKU_INELIGIBLE', 'MISSING_DATA', 'MINIMUM_ORDER', 'CART_TYPE', 'NO_SHIPPING_FEE', 'NOT_FOR_THIS_CART'])
  .nullable();
const isoTime = z.iso.datetime();

export const cartResponseSchema = z.object({
  quote: z.object({ id: z.string(), expiresAt: isoTime }).nullable(),
  lines: z.array(
    z.object({
      productId: z.int(),
      quantity: z.int(),
      status: z.enum(['OK', 'UNAVAILABLE', 'OUT_OF_STOCK', 'INSUFFICIENT_STOCK']),
      availableStock: z.int(),
      lineTotalVnd: z.int(),
      product: z
        .object({
          id: z.int(),
          slug: z.string(),
          name: z.string(),
          brandName: z.string(),
          imageUrl: z.string(),
          partnerId: z.int().nullable(),
          listPriceVnd: z.int(),
          salePriceVnd: z.int(),
          discountPercent: z.number(),
          discountEndsAt: isoTime.nullable(),
          saleEventId: z.int().nullable(),
          condition: z.string(),
          itemType: z.string(),
          modelFamilyId: z.int().nullable(),
          conditionNodeIds: z.array(z.int()),
          conditionLabels: z.array(z.string()),
        })
        .nullable(),
    }),
  ),
  gifts: givenGiftsResponseSchema,
  subtotalVnd: z.int(),
  benefitSubtotalVnd: z.int(),
  discountVnd: z.int(),
  totalVnd: z.int(),
  depositVnd: z.int(),
  isOnlinePayment: z.boolean(),
  couponCode: z.string().nullable(),
  voucherDiscountVnd: z.int(),
  voucherRefusal: refusal,
  rank: z.object({ code: z.string(), bps: z.int(), capVnd: z.int() }).nullable(),
  rankDiscountVnd: z.int(),
  rankRefusal: refusal,
  freeshipCode: z.string().nullable(),
  shippingDiscountVnd: z.int(),
  freeshipRefusal: refusal,
  earnedPoints: z.int(),
  itemCount: z.int(),
  hasIssues: z.boolean(),
});
