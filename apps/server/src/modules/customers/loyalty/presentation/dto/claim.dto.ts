import { z } from 'zod';
import { idSchema, vndSchema } from '#platform/http/request.schema.js';
import { reasonSchema, requestKeySchema } from './reward.dto.js';

const isoTime = z.iso.datetime();

export const submitClaimSchema = z.object({
  /** The number of the old invoice or transfer. */
  transactionReference: requestKeySchema,
  transactionDate: z
    .string()
    .max(40)
    .refine((date) => Number.isFinite(Date.parse(date)), 'Enter a date.'),
  claimedVnd: vndSchema,
  note: z
    .string()
    .nullish()
    .transform((note) => note?.slice(0, 1000) ?? null),
  evidenceIds: z
    .array(idSchema)
    .min(1)
    .max(12)
    .refine((ids) => new Set(ids).size === ids.length, 'Choose every photo once.'),
});
export type SubmitClaimDto = z.output<typeof submitClaimSchema>;

export const reviewClaimSchema = z.discriminatedUnion('decision', [
  z.object({ decision: z.literal('rejected'), reason: reasonSchema }),
  z.object({
    decision: z.literal('approved'),
    reason: reasonSchema,
    recognizedVnd: vndSchema,
    verifiedReference: requestKeySchema,
    /** The admin checked the purchase itself, not only the photo. */
    transactionVerified: z.literal(true),
  }),
]);
export type ReviewClaimDto = z.output<typeof reviewClaimSchema>;

export const memberClaimResponseSchema = z.object({
  id: z.int(),
  userId: z.int(),
  status: z.enum(['submitted', 'approved', 'rejected']),
  transactionReference: z.string(),
  transactionDate: isoTime,
  claimedVnd: z.int(),
  note: z.string().nullable(),
  recognizedVnd: z.int().nullable(),
  verifiedReference: z.string().nullable(),
  reviewReason: z.string().nullable(),
  reviewedAt: isoTime.nullable(),
  createdAt: isoTime,
});
export const staffClaimResponseSchema = memberClaimResponseSchema.extend({ reviewedByUserId: z.int().nullable() });

const evidence = z.array(
  z.object({
    id: z.int(),
    originalName: z.string(),
    mimeType: z.string(),
    sizeBytes: z.int(),
    createdAt: isoTime,
  }),
);
export const memberClaimDetailResponseSchema = memberClaimResponseSchema.extend({ evidence });
export const staffClaimDetailResponseSchema = staffClaimResponseSchema.extend({
  evidence,
  customer: z.object({ name: z.string(), email: z.string(), phone: z.string().nullable() }).nullable(),
});
