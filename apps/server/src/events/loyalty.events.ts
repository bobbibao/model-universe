import { z } from 'zod';
import { defineEvent } from './define-event.js';

/** A member has more points to spend. */
export const pointsEarnedEvent = defineEvent(
  'loyalty.PointsEarned.v1',
  z.object({
    userId: z.int().positive(),
    points: z.int().positive(),
    source: z.enum(['order', 'review', 'profile']),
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
