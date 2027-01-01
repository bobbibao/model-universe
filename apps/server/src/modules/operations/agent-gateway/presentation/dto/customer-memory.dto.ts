import { z } from 'zod';
import { FACT_KINDS } from '../../domain/assistant/customer-fact.js';
import { CUSTOMER_DATA } from '../../domain/settings/saved-setting.js';

export const customerMemoryResponseSchema = z.object({
  /** What of the account the assistant reads; empty while the shop switched it off. */
  used: z.array(z.enum(CUSTOMER_DATA)),
  facts: z.array(
    z.object({
      id: z.int(),
      kind: z.enum(FACT_KINDS),
      text: z.string(),
      /** The words of the customer. */
      quote: z.string(),
      learnedAt: z.iso.datetime(),
    }),
  ),
});
