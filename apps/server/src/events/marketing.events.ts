import { z } from 'zod';
import { defineEvent } from './define-event.js';

/** Ads or a whole campaign stopped, and every admin should know. */
export const adsStoppedEvent = defineEvent(
  'marketing.AdsStopped.v1',
  z.object({
    /**
     * `ad_overspent`: an ad spent more than its budget and ended. `month_overspent`: the ads together spent more than the
     * cap of the month, and all were paused. The others: an admin did it.
     */
    cause: z.enum(['ad_overspent', 'month_overspent', 'ad_paused', 'agent_ads_paused', 'campaign_ended']),
    /** The ad, the campaign or the month (`YYYY-MM`); `null` for all ads of the agent. */
    subject: z.string().nullable(),
    /** How many ads stopped. */
    adCount: z.int().nonnegative(),
    /** What was spent and what was allowed, when that was the cause. */
    spentVnd: z.int().nonnegative().nullable(),
    limitVnd: z.int().nonnegative().nullable(),
    byUserId: z.int().positive().nullable(),
  }),
);
