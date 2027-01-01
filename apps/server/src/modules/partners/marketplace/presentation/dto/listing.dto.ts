import { z } from 'zod';
import { personal } from '#platform/http/personal.js';
import { idSchema, vndSchema } from '#platform/http/request.schema.js';
import { ASSEMBLY_STATES, LISTING_CONDITIONS, LISTING_STATUSES } from '../../domain/listing.entity.js';
import { PARTNER_STATUSES } from '../../domain/partner.entity.js';
import { customerContactSchema, isoTime, reasonSchema, uniqueIds, versionSchema } from './partner.dto.js';

const text = (max = 255) => z.string().trim().min(1).max(max);
const optionalText = (max = 255) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((value) => (value === undefined || value === '' ? null : value));
const textList = z
  .array(z.string().trim())
  .max(30)
  .default([])
  .transform((items) => items.filter((item) => item !== ''));

const contentShape = {
  name: text(),
  brandName: text(),
  modelCode: text(),
  scale: optionalText(),
  description: text(5000),
  descriptionEn: optionalText(5000),
  descriptionVi: optionalText(5000),
  condition: z.enum(LISTING_CONDITIONS),
  assemblyState: z.enum(ASSEMBLY_STATES),
  boxCondition: text(),
  includedAccessories: textList,
  defects: textList,
  priceVnd: vndSchema,
  stock: z.int().min(1).max(100_000),
  dispatchDays: z.int().min(1).max(30),
  categoryId: idSchema.nullish().transform((id) => id ?? null),
  weight: optionalText(),
  dimensions: optionalText(),
};
const contentSchema = z.object(contentShape);

export const createListingSchema = contentSchema.extend({
  photoIds: uniqueIds(10),
  /** The seller described the real condition and everything that is missing. */
  conditionConfirmed: z.literal(true),
});
export type CreateListingDto = z.output<typeof createListingSchema>;

/** The part of a request that describes the goods. */
export const contentOf = (request: CreateListingDto): z.output<typeof contentSchema> => contentSchema.parse(request);

const change = { expectedVersion: versionSchema };
/** What sellers do with their own listing. */
export const ownListingActionSchema = z.discriminatedUnion('action', [
  createListingSchema.extend({
    ...change,
    action: z.literal('edit'),
    expectedStock: z.int().min(0).optional(),
  }),
  z.object({ ...change, action: z.enum(['submit', 'hide']) }),
]);
export type OwnListingActionDto = z.output<typeof ownListingActionSchema>;

/** What admins decide about a listing. */
export const moderateListingSchema = z.discriminatedUnion('action', [
  z.object({
    ...change,
    action: z.literal('approve'),
    reason: reasonSchema,
    actualPhotosVerified: z.literal(true),
    descriptionVerified: z.literal(true),
  }),
  z.object({ ...change, action: z.enum(['reject', 'publish', 'hide']), reason: reasonSchema }),
]);
export type ModerateListingDto = z.output<typeof moderateListingSchema>;

/** Beside the files, in the multipart form. */
export const photoConsentSchema = z.object({ publicationConsent: z.literal('true') });

const photo = z.object({
  id: z.int(),
  ownerUserId: z.int(),
  url: z.string(),
  sha256: z.string(),
  originalName: z.string(),
  publicationConsentAt: isoTime,
});
export const photosResponseSchema = z.array(photo);

const summaryShape = {
  id: z.int(),
  partnerId: z.int(),
  sku: z.string(),
  name: z.string(),
  imageUrl: z.string(),
  priceVnd: z.int(),
  stock: z.int(),
  condition: z.enum(LISTING_CONDITIONS),
  status: z.enum(LISTING_STATUSES),
  version: z.int(),
  dispatchDays: z.int(),
};

export const listingResponseSchema = z.object({
  ...summaryShape,
  brandName: z.string(),
  modelCode: z.string(),
  scale: z.string().nullable(),
  description: z.string(),
  descriptionEn: z.string().nullable(),
  descriptionVi: z.string().nullable(),
  assemblyState: z.enum(ASSEMBLY_STATES),
  boxCondition: z.string(),
  includedAccessories: z.array(z.string()),
  defects: z.array(z.string()),
  categoryId: z.int().nullable(),
  weight: z.string().nullable(),
  dimensions: z.string().nullable(),
  photos: photosResponseSchema,
  events: z.array(
    z.object({
      id: z.int(),
      listingId: z.int(),
      partnerId: z.int(),
      actorUserId: z.int(),
      version: z.int(),
      action: z.string(),
      details: personal(z.record(z.string(), z.unknown())),
      createdAt: isoTime,
    }),
  ),
});

export const listingForAdminResponseSchema = listingResponseSchema.extend({
  seller: z.object({
    partnerId: z.int(),
    status: z.enum(PARTNER_STATUSES),
    maxListings: z.int(),
    maxListingValueVnd: z.int(),
    account: customerContactSchema.nullable(),
  }),
});

export const listingListResponseSchema = z.object({ rows: z.array(z.object(summaryShape)), count: z.int() });

export const listingQueueResponseSchema = z.object({
  rows: z.array(z.object({ ...summaryShape, partnerName: z.string().nullable() })),
  count: z.int(),
});
