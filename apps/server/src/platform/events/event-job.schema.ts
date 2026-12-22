import { z } from 'zod';

/** One event in the `events` queue; its job id is the event id, so the queue holds it once. */
export const eventJobSchema = z.object({
  id: z.string().min(1),
  type: z.string().min(1),
  occurredAt: z.iso.datetime(),
  payload: z.unknown(),
  requestId: z.string().optional(),
});

export type EventJob = z.infer<typeof eventJobSchema>;
