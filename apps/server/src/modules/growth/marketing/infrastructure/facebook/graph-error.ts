import { z } from 'zod';

const failureSchema = z.object({
  error: z.object({ message: z.string().optional(), is_transient: z.boolean().optional() }),
});

/** What the Graph API says about a request it did not take. */
export const explainGraphError = (answer: unknown) => {
  const failure = failureSchema.safeParse(answer).data?.error;
  return { message: failure?.message, isTransient: failure?.is_transient ?? false };
};

export const GRAPH_URL = 'https://graph.facebook.com';
