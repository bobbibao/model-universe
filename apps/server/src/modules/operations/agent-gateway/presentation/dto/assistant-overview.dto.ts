import { z } from 'zod';
import { ANSWER_TIERS } from '../../application/assistant/ports/assistant-answer.repository.interface.js';

/** Today, a week, a month or a quarter. */
export const overviewQuerySchema = z.object({ days: z.coerce.number().int().min(1).max(90).default(7) });

const count = z.int();
const speed = z.object({ median: count, p95: count }).nullable();
export const assistantOverviewResponseSchema = z.object({
  days: count,
  spentTodayVnd: count,
  spentThisMonthVnd: count,
  tiers: z.array(z.object({ tier: z.enum(ANSWER_TIERS), count })),
  handoffCount: count,
  /** Answers with a number the models had not read: written again, or shown without its sentence. */
  correctedCount: count,
  shortenedCount: count,
  /** From the question to the first word the customer sees, in milliseconds. */
  firstWordMs: speed,
  totalMs: speed,
});

export const reflexResponseSchema = z.object({
  id: z.string(),
  locale: z.string(),
  template: z.string(),
  /** Written by a person, or else learned from the models. */
  isTaught: z.boolean(),
  examples: z.array(z.string()),
  /** `shadow`: only compared with what the models answer. */
  status: z.enum(['shadow', 'on', 'off']),
  /** Switched off by an admin, whatever the status. */
  ownerOff: z.boolean(),
  /** All four since the status last changed. */
  hits: count,
  unhelped: count,
  matches: count,
  misses: count,
});
export const reflexListResponseSchema = z.array(reflexResponseSchema);

export const reflexIdSchema = z.string().regex(/^[\w-]{1,64}$/);
export const switchReflexSchema = z.object({ isOn: z.boolean() });
