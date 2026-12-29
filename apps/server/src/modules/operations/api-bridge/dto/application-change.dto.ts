import { z } from 'zod';
import { personal } from '#platform/http/personal.js';

export const changeIdSchema = z.uuid();

const facts = z.array(z.object({ label: z.string(), value: personal(z.string()) }));
export const applicationChangeResponseSchema = z.object({
  /** Who asks, such as Claude. */
  application: z.string(),
  sentence: z.string(),
  asked: facts,
  now: facts,
  isDone: z.boolean(),
  expiresAt: z.iso.datetime(),
});
export type ApplicationChangeDto = z.output<typeof applicationChangeResponseSchema>;

export const approveChangeSchema = z.object({ code: z.string().trim().min(6).max(32) });
export type ApproveChangeDto = z.output<typeof approveChangeSchema>;
