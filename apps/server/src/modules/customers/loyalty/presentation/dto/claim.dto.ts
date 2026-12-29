import { z } from 'zod';
import { personal } from '#platform/http/personal.js';
import { idSchema, vndSchema } from '#platform/http/request.schema.js';
import { dateTextSchema, reasonSchema, requestKeySchema } from './reward.dto.js';

const isoTime = z.iso.datetime();

export const submitClaimSchema = z.object({
  /** The number of the old invoice or transfer. */
  transactionReference: requestKeySchema,
  transactionDate: dateTextSchema,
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
  note: personal(z.string().nullable()),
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
    originalName: personal(z.string()),
    mimeType: z.string(),
    sizeBytes: z.int(),
    createdAt: isoTime,
  }),
);
export const memberClaimDetailResponseSchema = memberClaimResponseSchema.extend({ evidence });
export const staffClaimDetailResponseSchema = staffClaimResponseSchema.extend({
  evidence,
  customer: z
    .object({ name: personal(z.string()), email: personal(z.string()), phone: personal(z.string().nullable()) })
    .nullable(),
});
