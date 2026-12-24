import { z } from 'zod';
import { InvalidRequestError } from '#common/domain/errors.js';

const noteSchema = z.string().trim().max(1000).optional();
const editsSchema = z.record(z.string(), z.unknown());

/** What a person says to a proposal. Who they are and the grant never come from the browser. */
export const proposalDecisionSchema = z.object({
  type: z.enum(['approve', 'edit', 'reject', 'respond']),
  option_id: z.string().optional(),
  args: editsSchema.optional(),
  note: noteSchema,
  confirm_total_vnd: z.number().optional(),
});

/** What a person says to the calls of the copilot, one for each in their order. */
export const toolDecisionsSchema = z.object({
  decisions: z.array(
    z.object({ type: z.enum(['approve', 'edit', 'reject']), args: editsSchema.optional(), note: noteSchema }),
  ),
});

export const parseDecision = <T>(schema: z.ZodType<T>, resume: unknown): T => {
  const { data, error } = schema.safeParse(resume);
  if (error)
    throw new InvalidRequestError('The decision is not valid.', {
      reason: 'DECISION_NOT_VALID',
      details: error.issues.map(({ path, message }) => ({ path: path.join('.') || 'resume', message })),
    });
  return data;
};
