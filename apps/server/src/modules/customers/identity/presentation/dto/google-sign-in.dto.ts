import { z } from 'zod';

/** A person clicked a link: a wrong value counts as none instead of answering with an error. */
export const startGoogleSignInSchema = z.object({
  locale: z.enum(['vi', 'en']).optional().catch(undefined),
  /** A longer one does not fit into the cookie. */
  redirect: z.string().max(1000).optional().catch(undefined),
});
export type StartGoogleSignInDto = z.output<typeof startGoogleSignInSchema>;

/** Google leaves the code out when the person cancels. */
export const googleCallbackSchema = z.object({
  state: z.string().optional().catch(undefined),
  code: z.string().optional().catch(undefined),
});
export type GoogleCallbackDto = z.output<typeof googleCallbackSchema>;

export const signInProvidersResponseSchema = z.object({ google: z.boolean() });
