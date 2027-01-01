import { z } from 'zod';
import { personal } from '#platform/http/personal.js';
import { idSchema, vndSchema } from '#platform/http/request.schema.js';
import { dateTextSchema, reasonSchema, requestKeySchema } from './reward.dto.js';

const code = z.string().trim().min(1).max(128).toUpperCase().nullable().default(null);
const evidenceIds = z
  .array(idSchema)
  .min(1)
  .max(12)
  .refine((ids) => new Set(ids).size === ids.length);

export const updateClaimSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('cancel') }),
  z.object({ action: z.literal('supplement'), evidenceIds }),
]);
export type UpdateClaimDto = z.output<typeof updateClaimSchema>;

const isoTime = z.iso.datetime();

export const submitClaimSchema = z.object({
  /** The number of the old invoice or transfer. */
  transactionReference: requestKeySchema.optional(),
  productName: z.string().trim().min(1).max(255).nullable().default(null),
  quantity: z.int().min(1).max(2147483647).nullable().default(null),
  channel: z.string().trim().min(1).max(80).nullable().default(null),
  orderCode: code,
  transferCode: code,
  trackingCode: code,
  transactionDate: dateTextSchema,
  claimedVnd: vndSchema,
  note: z
    .string()
    .nullish()
    .transform((note) => note?.slice(0, 1000) ?? null),
  evidenceIds,
});
export type SubmitClaimDto = z.output<typeof submitClaimSchema>;

export const reviewClaimSchema = z.discriminatedUnion('decision', [
  z.object({
    decision: z.literal('corrected'),
    reason: reasonSchema,
    recognizedVnd: z.int().min(0).max(2147483647),
    requestKey: requestKeySchema,
    transactionVerified: z.literal(true),
  }),
  z.object({ decision: z.literal('checking'), reason: reasonSchema }),
  z.object({ decision: z.literal('needs_evidence'), reason: reasonSchema }),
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
  status: z.enum(['submitted', 'checking', 'needs_evidence', 'approved', 'rejected', 'cancelled']),
  transactionReference: personal(z.string()),
  transactionDate: isoTime,
  claimedVnd: z.int(),
  productName: personal(z.string().nullable()),
  quantity: z.int().nullable(),
  channel: personal(z.string().nullable()),
  orderCode: personal(z.string().nullable()),
  transferCode: personal(z.string().nullable()),
  trackingCode: personal(z.string().nullable()),
  awardedPoints: z.int().nullable(),

  note: personal(z.string().nullable()),
  recognizedVnd: z.int().nullable(),
  verifiedReference: personal(z.string().nullable()),
  reviewReason: personal(z.string().nullable()),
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
  member: z.object({ tier: z.string(), lifetime: z.int(), available: z.int() }).nullable(),
  customer: z
    .object({ name: personal(z.string()), email: personal(z.string()), phone: personal(z.string().nullable()) })
    .nullable(),
});
