import { z } from 'zod';
import { SOURCE_STATUSES } from '../policies/market.policy.js';

const marketEventResponseSchema = z.object({
  id: z.int(),
  code: z.string(),
  name: z.string(),
  startsOn: z.iso.date(),
  endsOn: z.iso.date(),
  leadDays: z.int(),
  categories: z.array(z.string()),
});
export type MarketEventDto = z.output<typeof marketEventResponseSchema>;
export const marketEventsResponseSchema = z.array(marketEventResponseSchema);

const marketSourceResponseSchema = z.object({
  name: z.string(),
  status: z.enum(SOURCE_STATUSES),
  detail: z.string().nullable(),
  lastRunAt: z.iso.datetime().nullable(),
  lastSuccessAt: z.iso.datetime().nullable(),
});
export type MarketSourceDto = z.output<typeof marketSourceResponseSchema>;
export const marketSourcesResponseSchema = z.array(marketSourceResponseSchema);
