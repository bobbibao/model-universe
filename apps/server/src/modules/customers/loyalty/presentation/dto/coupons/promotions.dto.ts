import { z } from 'zod';
import { ledgerKindSchema } from '../reward.dto.js';
import { wheelPrizeKindResponseSchema } from '../wheel.dto.js';

export const checkInResponseSchema = z.object({
  day: z.int(),
  streak: z.int(),
  points: z.int(),
  couponCode: z.string().nullable(),
});

export const spinResponseSchema = z.object({
  /** The field of the wheel it stops on. */
  prizeId: z.int(),
  label: z.string(),
  prize: wheelPrizeKindResponseSchema,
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

const referralCode = z.string().trim().max(32);
export const referralCodeSchema = z.object({ code: referralCode });
export type ReferralCodeDto = z.output<typeof referralCodeSchema>;
export const referralResponseSchema = z.object({ points: z.int() });
export const referralCheckResponseSchema = z.object({ isValid: z.boolean() });

export const freeShippingResponseSchema = z.array(
  z.object({ code: z.string(), minOrderVnd: z.int(), maxShippingVnd: z.int() }),
);
