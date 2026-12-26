import { z } from 'zod';
import { ledgerKindSchema } from '../rewards/reward.dto.js';

export const checkInResponseSchema = z.object({
  day: z.int(),
  streak: z.int(),
  points: z.int(),
  couponCode: z.string().nullable(),
});

export const spinResponseSchema = z.object({
  index: z.int(),
  label: z.string(),
  prize: z.discriminatedUnion('kind', [
    z.object({ kind: z.literal('points'), points: z.int() }),
    z.object({
      kind: z.literal('voucher'),
      percent: z.int(),
      maxDiscountVnd: z.int(),
      minOrderVnd: z.int(),
    }),
    z.object({ kind: z.literal('freeship'), maxShippingVnd: z.int(), minOrderVnd: z.int() }),
    z.object({ kind: z.literal('none') }),
  ]),
  couponCode: z.string().nullable(),
});

export const missionResponseSchema = z.object({
  mission: z.enum(['complete_profile', 'first_order', 'review', 'share']),
  points: z.int(),
});

export const savedVoucherResponseSchema = z.object({ couponId: z.int(), code: z.string() });

export const recentRewardsResponseSchema = z.object({
  balance: z.int(),
  latestId: z.int(),
  rewards: z.array(z.object({ id: z.int(), points: z.int(), kind: ledgerKindSchema, reason: z.string() })),
});
