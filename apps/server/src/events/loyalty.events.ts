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
export type PointsEarnedPayload = z.infer<typeof pointsEarnedEvent.schema>;
