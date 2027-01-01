import { z } from 'zod';
import { memberClaimResponseSchema } from './claim.dto.js';
import { giftResponseSchema, memberLedgerResponseSchema, memberRewardResponseSchema } from './reward.dto.js';

const isoTime = z.iso.datetime();
const tier = z.object({ name: z.string(), points: z.int() });

export const membershipResponseSchema = z.object({
  active: z.boolean(),
  policyVersion: z.int().nullable(),
  balances: z.object({
    available: z.int(),
    debt: z.int(),
    lifetime: z.int(),
    used: z.int(),
    tier,
    nextTier: tier.nullable(),
  }),
  tiers: z.array(tier),
  pending: z.array(
    z.object({
      orderId: z.int(),
      status: z.enum(['PROCESSING', 'SHIPPED', 'DELIVERED', 'RETURN_CONTROL']),
      paymentStatus: z.enum(['PENDING', 'PAID']),
      createdAt: isoTime,
      creditsAt: isoTime.nullable(),
      points: z.int(),
    }),
  ),
  rewards: z.array(
    z.object({
      key: z.string(),
      kind: z.enum(['fixed', 'percent', 'freeship']),
      points: z.int(),
      amount: z.int(),
      minOrderVnd: z.int(),
      maxDiscountVnd: z.int(),
    }),
  ),
  gifts: z.array(giftResponseSchema.extend({ available: z.boolean() })),
  claims: z.array(memberClaimResponseSchema),
  history: z.array(memberLedgerResponseSchema),
  wallet: z.array(
    memberRewardResponseSchema.extend({
      coupon: z
        .object({
          id: z.int(),
          code: z.string(),
          discountPercent: z.int(),
          fixedAmountVnd: z.int(),
          maxDiscountVnd: z.int().nullable(),
          maxShippingVnd: z.int().nullable(),
          minOrderVnd: z.int(),
          expirationDate: isoTime,
          reservedOrderId: z.int().nullable(),
          usedAt: isoTime.nullable(),
        })
        .nullable(),
    }),
  ),
});
