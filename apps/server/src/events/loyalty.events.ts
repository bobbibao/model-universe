import { z } from 'zod';
import { defineEvent } from './define-event.js';

export const claimChangedEvent = defineEvent(
  'loyalty.ClaimChanged.v1',
  z.object({
    userId: z.int().positive(),
    claimId: z.int().positive(),
    status: z.enum(['submitted', 'checking', 'needs_evidence', 'approved', 'rejected', 'cancelled', 'corrected']),
    points: z.int(),
    tier: z.string().nullable(),
  }),
);
export type ClaimChangedPayload = z.infer<typeof claimChangedEvent.schema>;

/** A member has more points to spend. */
export const pointsEarnedEvent = defineEvent(
  'loyalty.PointsEarned.v1',
  z.object({
    userId: z.int().positive(),
    points: z.int().positive(),
    source: z.enum(['order', 'review', 'profile', 'referral', 'welcome']),
    /** The order, the review or the member. */
    entityId: z.int().positive(),
  }),
);
const ids = z.array(z.int().positive()).readonly();

/** The daily check of the promotions found something for a person to look at. */
export const promotionProblemsFoundEvent = defineEvent(
  'loyalty.PromotionProblemsFound.v1',
  z.object({
    day: z.iso.date(),
    negativeProfitOrderIds: ids,
    doubleEarnedOrderIds: ids,
    changedPriceProductIds: ids,
  }),
);
export type PointsEarnedPayload = z.infer<typeof pointsEarnedEvent.schema>;

/** A member's own voucher ends in at most `hours` hours, and nothing of it is used. */
export const voucherExpiringEvent = defineEvent(
  'loyalty.VoucherExpiring.v1',
  z.object({
    couponId: z.int().positive(),
    userId: z.int().positive(),
    code: z.string(),
    hours: z.union([z.literal(24), z.literal(72)]),
    expiresAt: z.iso.datetime(),
    discountPercent: z.int().min(0),
    fixedAmountVnd: z.int().min(0),
    maxDiscountVnd: z.int().nullable(),
    /** Set for a voucher on the delivery fee. */
    maxShippingVnd: z.int().nullable(),
  }),
);
