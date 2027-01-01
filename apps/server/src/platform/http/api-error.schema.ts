import { z } from 'zod';

/** The one error body of the API, the shape of today's Agent API contract. */
export const apiErrorSchema = z
  .object({
    error: z.string().describe('What went wrong, in English.'),
    code: z.enum([
      'invalid_request',
      'unauthorized',
      'forbidden',
      'not_found',
      'conflict',
      'rate_limited',
      'unavailable',
      'internal',
    ]),
    reason: z.string().optional().describe('A stable name clients can translate, such as PAYMENT_EXPIRED.'),
    details: z.array(z.object({ path: z.string(), message: z.string(), reason: z.string().optional() })).optional(),
    reference: z.string().optional().describe('Of a failure the shop was told about: the person can quote it.'),
    retryable: z.boolean().optional().describe('The same request can succeed later without a change.'),
  })
  .meta({ id: 'ApiError' });

export type ApiError = z.infer<typeof apiErrorSchema>;
