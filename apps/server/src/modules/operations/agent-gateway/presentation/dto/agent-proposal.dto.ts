import { z } from 'zod';
import { vndSchema } from '#platform/http/request.schema.js';

/** As the Agent Server names its threads. */
export const threadIdSchema = z.string().regex(/^[A-Za-z0-9-]{1,64}$/);

export const waitingProposalsResponseSchema = z.array(
  z.object({
    threadId: z.string(),
    title: z.string(),
    kind: z.string().nullable(),
    severity: z.string().nullable(),
    changedAt: z.iso.datetime(),
  }),
);

export const proposalResponseSchema = z.object({
  threadId: z.string(),
  summary: z.string(),
  expiresAt: z.string().nullable(),
  options: z.array(
    z.object({
      optionId: z.string(),
      title: z.string(),
      rationale: z.string(),
      tier: z.string().nullable(),
      totalVnd: z.int(),
      isRecommended: z.boolean(),
      work: z.string(),
      actions: z.array(
        z.object({ description: z.string(), endpoint: z.string(), body: z.record(z.string(), z.unknown()) }),
      ),
    }),
  ),
});

export const searchCasesSchema = z.object({
  q: z.string().trim().max(200).default(''),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
export type SearchCasesDto = z.output<typeof searchCasesSchema>;

export const finishedCasesResponseSchema = z.array(
  z.object({
    threadId: z.string(),
    kind: z.string().nullable(),
    outcome: z.string().nullable(),
    verdict: z.string().nullable(),
    story: z.string(),
    lessons: z.array(z.string()),
    closedAt: z.iso.datetime(),
  }),
);

const note = z.string().trim().min(1).max(1000);
export const decideProposalSchema = z.discriminatedUnion('decision', [
  z.object({
    decision: z.literal('approve'),
    optionId: z.string().max(100),
    confirmTotalVnd: z
      .union([z.literal(0), vndSchema])
      .optional()
      .describe(
        'The total of the option, typed by the person. Needed above 0, and for the tier "high" also when it is 0.',
      ),
    note: note.optional(),
  }),
  z.object({ decision: z.literal('reject'), note: note.optional() }),
  /** The agent reads it and proposes again. */
  z.object({ decision: z.literal('answer'), note }),
]);
export type DecideProposalDto = z.output<typeof decideProposalSchema>;
