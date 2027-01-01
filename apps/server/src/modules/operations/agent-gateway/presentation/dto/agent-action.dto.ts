import { z } from 'zod';
import { pageQueryFields } from '#platform/http/request.schema.js';

export const listAgentActionsSchema = z.object({
  ...pageQueryFields,
  writeClass: z.enum(['shop_change', 'protective', 'ingestion']).optional(),
  /** A part of the key, the endpoint or the thread. */
  text: z.string().trim().min(1).max(100).optional(),
});
export type ListAgentActionsDto = z.output<typeof listAgentActionsSchema>;

const text = z.string().nullable();
const agentActionResponseSchema = z.object({
  id: z.int(),
  idempotencyKey: z.string(),
  endpoint: z.string(),
  status: z.enum(['pending', 'applied', 'reverted', 'failed']),
  /** What the agent was answered. */
  answer: z.object({ ref: z.string(), detail: z.string() }),
  revertedByKey: text,
  canRevert: z.boolean(),
  revertedAt: z.iso.datetime().nullable(),
  threadId: text,
  runId: text,
  optionId: text,
  actionId: text,
  stepNo: z.int().nullable(),
  writeClass: text,
  /** `admin`: a person did it on the admin site; `grant`: a person approved it; `auto_low`: the owner's mode for the capability allowed it. */
  approvalMode: text,
  approverUserId: z.int().nullable(),
  grantJti: text,
  riskTier: text,
  policyVersion: text,
  modelProfile: text,
  promptVersion: text,
  traceId: text,
  createdAt: z.iso.datetime(),
});

export const revertedActionResponseSchema = z.object({ ref: z.string(), detail: z.string() });

export const agentActionPageResponseSchema = z.object({
  items: z.array(agentActionResponseSchema),
  page: z.int(),
  perPage: z.int(),
  total: z.int(),
});
