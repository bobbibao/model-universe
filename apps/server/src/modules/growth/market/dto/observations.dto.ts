import { z } from 'zod';
import { webAddressSchema } from './competitor.dto.js';
import { MAX_PRICE_VND, MAX_TITLE_LENGTH, SOURCE_STATUSES } from '../policies/market.policy.js';

const COLLECTORS = ['trends', 'competitor_sites', 'fixture'] as const;

const moment = z.union([z.iso.datetime({ offset: true }), z.iso.date()]).transform((text) => new Date(text));
/** An empty text says nothing; one that is too long is cut. */
const text = (length: number) =>
  z
    .string()
    .nullish()
    .transform((written) => {
      const known = written?.trim().slice(0, length);
      return known === undefined || known === '' ? null : known;
    });

/** `POST /market/observations` of the Agent API (`packages/contracts/openapi/web-agent-api.yaml`). */
export const marketObservationsSchema = z.object({
  source: z.enum(COLLECTORS),
  status: z.enum(SOURCE_STATUSES).default('ok'),
  detail: text(1_000),
  observed_at: moment,
  trends: z
    .array(
      z.object({
        keyword: z.string().trim().min(1).max(100),
        geo: z.string().trim().length(2).default('VN'),
        date: z.iso.date(),
        interest: z.int().min(0).max(100),
      }),
    )
    .max(500)
    .default([]),
  competitor_prices: z
    .array(
      z.object({
        competitor: z.string().trim(),
        sku: text(255),
        url: webAddressSchema,
        title: text(MAX_TITLE_LENGTH),
        price_vnd: z.int().min(1).max(MAX_PRICE_VND),
        observed_at: moment.optional(),
        confidence: z.number().min(0).max(1).default(1),
      }),
    )
    .max(500)
    .default([]),
  competitor_campaigns: z
    .array(
      z.object({
        competitor: z.string().trim(),
        title: text(MAX_TITLE_LENGTH).pipe(z.string()),
        category: text(255),
        discount_pct: z.number().gt(0).max(100).nullish(),
        starts_at: moment.nullish(),
        ends_at: moment.nullish(),
        url: webAddressSchema.nullish(),
      }),
    )
    .max(100)
    .default([]),
});
export type MarketObservationsDto = z.output<typeof marketObservationsSchema>;
