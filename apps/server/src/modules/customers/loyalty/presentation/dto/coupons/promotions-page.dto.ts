import { z } from 'zod';
import { saleEventResponseSchema } from '../sale-campaign.dto.js';
import { voucherResponseSchema } from './voucher.dto.js';

const mission = z.enum(['complete_profile', 'first_order', 'review']);
const tier = z.object({ name: z.string(), points: z.int() });

export const promotionsResponseSchema = z.object({
  loyaltyOpen: z.boolean(),
  standing: z.array(voucherResponseSchema),
  drops: z.array(
    voucherResponseSchema.extend({ code: z.null(), claimLimit: z.int().nullable(), remaining: z.int().nullable() }),
  ),
  wheelPrizes: z.array(z.object({ id: z.int(), label: z.string() })),
  missions: z.array(z.object({ key: mission, points: z.int() })),
  events: z.array(saleEventResponseSchema),
});

export const myPromotionsResponseSchema = z.object({
  member: z.object({
    available: z.int(),
    lifetime: z.int(),
    tier,
    nextTier: tier.nullable(),
    rank: z.object({ code: z.string(), bps: z.int(), capVnd: z.int() }).nullable(),
    pending: z.object({ orders: z.int(), points: z.int() }),
  }),
  checkIn: z.object({
    doneToday: z.boolean(),
    streak: z.int(),
    nextReward: z.object({ day: z.int(), points: z.int(), isFreeShipping: z.boolean() }),
  }),
  spunToday: z.boolean(),
  missions: z.array(z.object({ key: mission, claimed: z.boolean(), ready: z.boolean() })),
  referral: z.object({
    code: z.string(),
    friends: z.int(),
    points: z.int(),
    canEnterCode: z.boolean(),
  }),
  saved: z.array(z.object({ couponId: z.int(), code: z.string() })),
});
