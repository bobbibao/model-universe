import { z } from 'zod';
import { personal } from '#platform/http/personal.js';
import { idSchema, vndSchema } from '#platform/http/request.schema.js';
import { LISTING_STATUSES } from '../../domain/listing.entity.js';
import { PARTNER_STATUSES } from '../../domain/partner.entity.js';

export const offsetSchema = z.coerce.number().int().min(0).max(2_147_483_647).default(0);
export const isoTime = z.iso.datetime();
export const reasonSchema = z.string().trim().min(1).max(1000);
export const versionSchema = z.int().min(1);
const text = (max = 500) => z.string().trim().min(1).max(max);

export const uniqueIds = (max: number) =>
  z
    .array(idSchema)
    .min(1)
    .max(max)
    .refine((ids) => new Set(ids).size === ids.length, 'Name each file once.');
const evidenceIds = uniqueIds(3);
const accepted = z.literal(true);

const payoutAccountSchema = z.object({
  bankName: text(),
  bankAccount: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9 -]{4,50}$/, 'Check the bank account number.'),
  accountHolder: text(),
});

const applicationSchema = z.object({
  legalName: text(),
  displayName: text(),
  phone: z
    .string()
    .trim()
    .regex(/^\+?[0-9 ()-]{8,20}$/, 'Check the contact phone.'),
  pickupAddress: text(),
  experience: text(1500),
  ...payoutAccountSchema.shape,
});

export const applySchema = z.object({ application: applicationSchema, evidenceIds, termsAccepted: accepted });
export type ApplyDto = z.output<typeof applySchema>;

const change = { expectedVersion: versionSchema };
/** What sellers do with their own profile. */
export const ownPartnerActionSchema = z.discriminatedUnion('action', [
  applySchema.extend({ ...change, action: z.literal('revise') }),
  z.object({
    ...change,
    action: z.literal('request_bank_change'),
    bank: payoutAccountSchema,
    evidenceIds,
    reason: reasonSchema,
    termsAccepted: accepted,
  }),
  z.object({ ...change, action: z.literal('request_close'), reason: reasonSchema, termsAccepted: accepted }),
]);
export type OwnPartnerActionDto = z.output<typeof ownPartnerActionSchema>;

const decision = { ...change, reason: reasonSchema };
const limits = { maxListings: z.int().min(1).max(1000), maxListingValueVnd: vndSchema };
/** What admins decide about a seller. */
export const partnerDecisionSchema = z.discriminatedUnion('action', [
  z.object({ ...decision, ...limits, action: z.literal('verify'), identityVerified: accepted, bankVerified: accepted }),
  z.object({ ...decision, ...limits, action: z.enum(['restrict', 'restore']) }),
  z.object({ ...decision, action: z.enum(['request_changes', 'reject', 'suspend', 'close']) }),
  z.object({ ...decision, action: z.literal('verify_bank_change'), bankVerified: accepted }),
  z.object({ ...decision, action: z.literal('reject_bank_change') }),
]);
export type PartnerDecisionDto = z.output<typeof partnerDecisionSchema>;

const status = z.enum(PARTNER_STATUSES);
export const listPartnersSchema = z.object({
  offset: offsetSchema,
  status: status.optional(),
  q: z.string().trim().max(100).optional(),
});
export type ListPartnersDto = z.output<typeof listPartnersSchema>;

const summaryShape = {
  id: z.int(),
  userId: z.int(),
  status,
  version: z.int(),
  identityVerifiedAt: isoTime.nullable(),
  bankVerifiedAt: isoTime.nullable(),
  maxListings: z.int().nullable(),
  maxListingValueVnd: z.int().nullable(),
  createdAt: isoTime,
  updatedAt: isoTime,
};

const evidenceFile = z.object({
  id: z.int(),
  ownerUserId: z.int(),
  originalName: personal(z.string()),
  mimeType: z.string(),
  sizeBytes: z.int(),
  sha256: z.string(),
  createdAt: isoTime,
});

const bankResponse = z.object({
  bankName: personal(z.string()),
  bankAccount: personal(z.string()),
  accountHolder: personal(z.string()),
});

export const customerContactSchema = z.object({
  id: z.int(),
  name: personal(z.string()),
  email: personal(z.string()),
  phone: personal(z.string().nullable()),
});

const partnerResponseSchema = z.object({
  ...summaryShape,
  application: bankResponse.extend({
    legalName: personal(z.string()),
    displayName: z.string(),
    phone: personal(z.string()),
    pickupAddress: personal(z.string()),
    experience: personal(z.string()),
  }),
  pendingBankChange: z
    .object({
      bank: bankResponse,
      evidenceIds: z.array(z.int()),
      previousVerifiedAt: isoTime,
      requestedAt: isoTime,
      reason: personal(z.string()),
    })
    .nullable(),
  events: z.array(
    z.object({
      id: z.int(),
      partnerId: z.int(),
      actorUserId: z.int(),
      action: z.string(),
      details: personal(z.record(z.string(), z.unknown())),
      createdAt: isoTime,
    }),
  ),
  evidence: z.array(evidenceFile),
  bankEvidence: z.array(evidenceFile),
});

/** Nest sends an empty body for a bare `null`, so the profile has a name. */
export const ownPartnerResponseSchema = z.object({ partner: partnerResponseSchema.nullable() });

export const sellerResponseSchema = z.object({ id: z.int(), displayName: z.string() });

export const partnerForAdminResponseSchema = partnerResponseSchema.extend({
  account: customerContactSchema.nullable(),
});

const count = z.int().min(0);
export const partnerQueueResponseSchema = z.object({
  rows: z.array(z.object({ ...summaryShape, displayName: z.string(), isBankChangePending: z.boolean() })),
  count,
  listings: z.record(z.string(), z.partialRecord(z.enum(LISTING_STATUSES), count)),
  summary: z.partialRecord(status, count),
});
