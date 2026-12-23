import { z } from 'zod';
import { EXTERNAL_REFERENCE_PATTERN } from '../../domain/external-reference.js';

const POSTGRES_INTEGER_MAX = 2_147_483_647;
export const vndSchema = z.int().min(1).max(POSTGRES_INTEGER_MAX);

export const orderIdSchema = z.coerce.number().int().min(1).max(POSTGRES_INTEGER_MAX);

export const createPaymentLinkSchema = z.object({ locale: z.enum(['vi', 'en']).default('vi') });
export type CreatePaymentLinkDto = z.output<typeof createPaymentLinkSchema>;

/** Staff write down money they saw on the bank statement, never money the customer says they sent. */
export const recordCollectionSchema = z.object({
  amountVnd: vndSchema,
  externalReference: z
    .string()
    .trim()
    .toUpperCase()
    .regex(EXTERNAL_REFERENCE_PATTERN, 'Use the bank reference: 8 to 128 letters, digits, ":", "_", "." or "-".'),
  reason: z.string().trim().min(1).max(1000),
  moneyVerified: z.literal(true),
});
export type RecordCollectionDto = z.output<typeof recordCollectionSchema>;

export const recordPrepaymentSchema = recordCollectionSchema.extend({ kind: z.enum(['receipt', 'topup']) });
export type RecordPrepaymentDto = z.output<typeof recordPrepaymentSchema>;
