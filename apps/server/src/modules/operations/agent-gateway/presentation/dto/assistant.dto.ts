import { z } from 'zod';
import { apiErrorSchema } from '#platform/http/api-error.schema.js';
import { idSchema } from '#platform/http/request.schema.js';
import { productCardResponseSchema } from '../../../../catalog/products/index.js';
import { customerActionSchema } from '../../application/assistant/customer-action.schema.js';

const HISTORY_SIZE = 8;
const HISTORY_TEXT = 1000;

export const askAssistantSchema = z.object({
  message: z.string().trim().min(1).max(3000),
  locale: z.enum(['vi', 'en']).default('vi'),
  /** The oldest first; only the last eight count. */
  history: z
    .array(z.object({ role: z.enum(['user', 'assistant']), text: z.string() }))
    .default([])
    .transform((said) =>
      said.slice(-HISTORY_SIZE).map(({ role, text }) => ({ role, text: text.slice(0, HISTORY_TEXT) })),
    ),
  /** The page the customer looks at, without the language. */
  path: z.string().max(600).default('/'),
  cart: z
    .array(z.object({ productId: idSchema, quantity: z.int().min(1).max(999) }))
    .max(100)
    .default([]),
});
export type AskAssistantDto = z.output<typeof askAssistantSchema>;

const products = z.array(productCardResponseSchema);

/** One line of the answer. */
export const assistantEventSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('progress'),
    step: z.enum(['thinking', 'analyzing', 'writing', 'cached', 'read']),
    /** What is read, with the step `read`. */
    kind: z.string().optional(),
  }),
  /** Before the first word of the answer. */
  z.object({ type: z.literal('products'), products }),
  z.object({ type: z.literal('answer'), delta: z.string() }),
  z.object({ type: z.literal('restart') }).describe('Drop the products and the text shown so far.'),
  z
    .object({
      type: z.literal('reply'),
      answer: z.string(),
      products,
      sources: z.array(z.object({ label: z.string(), path: z.string() })),
      /** Nothing runs until the customer confirms it; then the browser calls the ordinary route. */
      actions: z.array(
        customerActionSchema.and(
          z.object({
            product: productCardResponseSchema.optional(),
            orderTotalVnd: z.int().optional(),
            returnLines: z.array(z.object({ orderItemId: z.int(), name: z.string(), maxQuantity: z.int() })).optional(),
          }),
        ),
      ),
    })
    .describe('The last line: it replaces what was shown.'),
  apiErrorSchema.extend({ type: z.literal('error') }).describe('The last line when it failed.'),
]);
