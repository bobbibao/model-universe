import { z } from 'zod';
import { idSchema } from '#platform/http/request.schema.js';
import { couponResponseSchema } from './coupon.dto.js';

const namedProducts = z
  .object({ items: z.array(z.object({ id: z.int(), name: z.string() })), more: z.int() })
  .nullable();

export const voucherResponseSchema = couponResponseSchema
  .pick({
    id: true,
    code: true,
    title: true,
    description: true,
    source: true,
    benefitType: true,
    discountPercent: true,
    fixedAmountVnd: true,
    maxDiscountVnd: true,
    maxShippingVnd: true,
    minOrderVnd: true,
    cartType: true,
    minTier: true,
    isClaimRequired: true,
    startsAt: true,
    expiresAt: true,
  })
  .extend({
    onlyProducts: namedProducts,
    excludedProducts: namedProducts,
    isPersonal: z.boolean(),
    usesLeft: z.int().nullable(),
  });

export const walletResponseSchema = z.object({
  ruleVersion: z.string(),
  memberCode: z.string().nullable(),
  vouchers: z.array(voucherResponseSchema),
});

export const compareVouchersSchema = z.object({
  items: z.array(z.object({ productId: idSchema, quantity: z.int().min(1).max(999) })).max(100),
  shippingFeeVnd: z.int().min(0).max(2_147_483_647).default(0),
  codes: z.array(z.string().max(64)).max(5).default([]),
});
export type CompareVouchersDto = z.output<typeof compareVouchersSchema>;

export const comparisonResponseSchema = z.object({
  ruleVersion: z.string(),
  rank: z.object({ code: z.string(), bps: z.int(), capVnd: z.int() }).nullable(),
  options: z.array(
    voucherResponseSchema.extend({
      refusal: z.string().nullable(),
      discountVnd: z.int(),
      rankDiscountVnd: z.int(),
      rankRefusal: z.string().nullable(),
      missingVnd: z.int(),
    }),
  ),
  bestCode: z.string().nullable(),
  bestFreeshipCode: z.string().nullable(),
  unpricedProductIds: z.array(z.int()),
});
