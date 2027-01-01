import { z } from 'zod';
import { idSchema, pageQueryFields, POSTGRES_INTEGER_MAX } from '#platform/http/request.schema.js';
import { competitorNameSchema, webAddressSchema } from './competitor.dto.js';
import { MAX_PRICE_VND, MAX_TITLE_LENGTH, PRICE_SOURCES } from '../policies/market.policy.js';

export const listPricesSchema = z.object({ competitorId: idSchema.optional(), ...pageQueryFields });
export type ListPricesDto = z.output<typeof listPricesSchema>;

export const addPriceSchema = z.object({
  competitorId: z.int().min(1).max(POSTGRES_INTEGER_MAX),
  /** Our product; needed unless `url` names the page of the competitor. */
  sku: z.string().trim().min(1).max(255).nullable().default(null),
  url: webAddressSchema.nullable().default(null),
  title: z.string().trim().min(1).max(MAX_TITLE_LENGTH).nullable().default(null),
  priceVnd: z.int().min(1).max(MAX_PRICE_VND),
  /** Now unless told otherwise. */
  observedOn: z.iso.date().optional(),
  /** Read the page again every day; only on the competitor's own website. */
  isWatched: z.boolean().default(false),
});
export type AddPriceDto = z.output<typeof addPriceSchema>;

export const importPricesSchema = z.object({ csv: z.string().min(1) });
export type ImportPricesDto = z.output<typeof importPricesSchema>;
export const importedPricesResponseSchema = z.object({ imported: z.int() });

const competitorPriceResponseSchema = z.object({
  id: z.int(),
  competitor: competitorNameSchema,
  ourProduct: z.object({ id: z.int(), sku: z.string(), name: z.string(), listPriceVnd: z.int() }).nullable(),
  url: z.string().nullable(),
  isWatched: z.boolean(),
  source: z.enum(PRICE_SOURCES),
  title: z.string().nullable(),
  priceVnd: z.int(),
  observedAt: z.iso.datetime(),
  confidence: z.number(),
});
export type CompetitorPriceDto = z.output<typeof competitorPriceResponseSchema>;

export const addedPriceResponseSchema = competitorPriceResponseSchema.omit({ competitor: true, ourProduct: true });
export type AddedPriceDto = z.output<typeof addedPriceResponseSchema>;

export const pricePageResponseSchema = z.object({
  items: z.array(competitorPriceResponseSchema),
  page: z.int(),
  perPage: z.int(),
  total: z.int(),
});
