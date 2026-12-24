import { z } from 'zod';

const bodySchema = z.record(z.string(), z.unknown());

/** An option of a proposal, as the agent computed it. */
const optionSchema = z.object({
  option_id: z.string(),
  strategy: z.string().default(''),
  tier: z.string().optional(),
  /** What the ads and the discounts of the option can cost together. */
  total_vnd: z.number().optional(),
  actions: z.array(
    z
      .object({
        action_id: z.string(),
        endpoint: z.string(),
        body: bodySchema,
        idempotency_key: z.string(),
        editable_fields: z.array(z.string()),
      })
      .transform((action) => ({
        actionId: action.action_id,
        endpoint: action.endpoint,
        body: action.body,
        idempotencyKey: action.idempotency_key,
        editableFields: action.editable_fields,
      })),
  ),
});
export type ProposalOption = z.output<typeof optionSchema>;

const proposalSchema = z.object({
  type: z.literal('proposal_review'),
  recommended_option_id: z.string().optional(),
  options: z.array(optionSchema),
});

/** Calls of the copilot that wait for a person, one decision for each. */
const toolReviewSchema = z.object({
  action_requests: z.array(z.object({ name: z.string(), args: bodySchema })),
  review_configs: z.array(z.object({ allowed_decisions: z.array(z.string()) })),
});

const messageSchema = z.object({
  type: z.string(),
  tool_calls: z.array(z.object({ id: z.string(), name: z.string(), args: bodySchema })).optional(),
});

const stateSchema = z.object({
  tasks: z.array(z.object({ interrupts: z.array(z.object({ value: z.unknown() })).default([]) })).default([]),
  values: z.object({ messages: z.array(z.unknown()).default([]) }).nullish(),
});

const waitingIn = (state: unknown): unknown[] => {
  const { data } = stateSchema.safeParse(state);
  return data?.tasks.flatMap(({ interrupts }) => interrupts.map(({ value }) => value)) ?? [];
};

/** The first that is one; anything else the thread waits for is skipped. */
const firstOf = <T>(values: readonly unknown[], schema: z.ZodType<T>): T | null => {
  for (const value of values) {
    const { data } = schema.safeParse(value);
    if (data !== undefined) return data;
  }
  return null;
};

export const findProposal = (state: unknown) => firstOf(waitingIn(state), proposalSchema);

export const findToolReview = (state: unknown) => {
  const review = firstOf(waitingIn(state), toolReviewSchema);
  if (!review) return null;
  const messages = stateSchema.safeParse(state).data?.values?.messages ?? [];
  const lastCalls = messages
    .map((message) => messageSchema.safeParse(message).data)
    .findLast((message) => message?.type === 'ai' && message.tool_calls !== undefined);
  return { ...review, calls: lastCalls?.tool_calls ?? [] };
};
