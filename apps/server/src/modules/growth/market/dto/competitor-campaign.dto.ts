import { z } from 'zod';
import { pageQueryFields, POSTGRES_INTEGER_MAX } from '#platform/http/request.schema.js';
import { competitorNameSchema, webAddressSchema } from './competitor.dto.js';
import { MAX_TITLE_LENGTH, PRICE_SOURCES } from '../policies/market.policy.js';

export const listCampaignsSchema = z.object(pageQueryFields);
export type ListCampaignsDto = z.output<typeof listCampaignsSchema>;

export const addCampaignSchema = z
  .object({
    competitorId: z.int().min(1).max(POSTGRES_INTEGER_MAX),
    title: z.string().trim().min(3).max(MAX_TITLE_LENGTH),
    category: z.string().trim().min(1).max(255).nullable().default(null),
    discountPercent: z.number().gt(0).max(100).nullable().default(null),
    startsOn: z.iso.date().nullable().default(null),
    endsOn: z.iso.date().nullable().default(null),
    url: webAddressSchema.nullable().default(null),
  })
  .refine(({ startsOn, endsOn }) => !startsOn || !endsOn || startsOn <= endsOn, {
    path: ['endsOn'],
    error: 'It cannot end before it starts.',
  });
export type AddCampaignDto = z.output<typeof addCampaignSchema>;

export const campaignResponseSchema = z.object({
  id: z.int(),
  competitor: competitorNameSchema,
  title: z.string(),
  category: z.string().nullable(),
  discountPercent: z.number().nullable(),
  startsAt: z.iso.datetime().nullable(),
  endsAt: z.iso.datetime().nullable(),
  url: z.string().nullable(),
  source: z.enum(PRICE_SOURCES),
  observedAt: z.iso.datetime(),
});
export type CampaignDto = z.output<typeof campaignResponseSchema>;

export const campaignPageResponseSchema = z.object({
  items: z.array(campaignResponseSchema),
  page: z.int(),
  perPage: z.int(),
  total: z.int(),
});
