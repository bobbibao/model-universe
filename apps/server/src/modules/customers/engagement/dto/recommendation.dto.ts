import { z } from 'zod';
import { idSchema } from '#platform/http/request.schema.js';
import { productCardResponseSchema } from '../../../catalog/products/index.js';
import { RECOMMENDATION_REASONS } from '../policies/recommendation.policy.js';
import {
  RECOMMENDATION_EVENTS,
  RECOMMENDATION_STRATEGIES,
  RECOMMENDATION_SURFACES,
} from '../models/recommendation-event.model.js';

const MAX_INTEGER = 2_147_483_647;
const MAX_DWELL_MS = 600_000;
const strategy = z.enum(RECOMMENDATION_STRATEGIES);
const surface = z.enum(RECOMMENDATION_SURFACES);
/** Made by the browser and kept there. */
const sessionKey = z.string().regex(/^[\w-]{8,64}$/, { error: 'Send the key of this browser.' });
const search = z.string().trim().max(120);

const idText = z.coerce.number<string>().int().min(1).max(MAX_INTEGER);

/** A list in one parameter; what is too much is left out. */
const partsOf = (separator: string, max: number) =>
  z
    .string()
    .default('')
    .transform((text) =>
      text
        .split(separator)
        .filter((part) => part.trim() !== '')
        .slice(0, max),
    );

export const recommendationsQuerySchema = z.object({
  surface: surface.default('home'),
  /** Of `items`; left out: the first of the place. */
  strategy: strategy.optional(),
  sessionKey: sessionKey.optional(),
  /** The product whose page is open. */
  productId: idSchema.optional(),
  /** Separated by commas, the latest first. */
  recentIds: partsOf(',', 20).pipe(z.array(idText)),
  /** Separated by `|`, the latest first. */
  recentQueries: partsOf('|', 10).pipe(z.array(search)),
  cartProductIds: partsOf(',', 50).pipe(z.array(idText)),
  cartSubtotalVnd: z.coerce.number().int().min(0).max(MAX_INTEGER).default(0),
  /** The slug of a category. */
  category: z.string().trim().max(255).optional(),
  q: search.optional(),
  maxPriceVnd: z.coerce.number().int().min(1).max(MAX_INTEGER).optional(),
  limit: z.coerce.number().int().min(1).max(12).optional(),
});
export type RecommendationsQueryDto = z.output<typeof recommendationsQuerySchema>;

const recommendations = z.array(
  z.object({
    product: productCardResponseSchema,
    reason: z.enum(RECOMMENDATION_REASONS),
    strategy,
    savingVnd: z.int().nullable(),
    hasPreownedOption: z.boolean(),
    freeShippingGapVnd: z.int().nullable(),
  }),
);
export const recommendationsResponseSchema = z.object({
  /** `false`: the shop shows no recommendations now. */
  isEnabled: z.boolean(),
  strategy,
  items: recommendations,
  sections: z.array(z.object({ strategy, items: recommendations })),
});

export const recordRecommendationEventSchema = z.object({
  eventType: z.enum(RECOMMENDATION_EVENTS),
  sessionKey,
  productId: idSchema.nullish(),
  sourceProductId: idSchema.nullish(),
  categorySlug: z.string().trim().max(255).nullish(),
  searchQuery: search.nullish(),
  strategy: strategy.nullish(),
  surface: surface.nullish(),
  dwellMs: z
    .number()
    .min(0)
    .transform((dwellMs) => Math.round(Math.min(MAX_DWELL_MS, dwellMs)))
    .nullish(),
});
export type RecordRecommendationEventDto = z.output<typeof recordRecommendationEventSchema>;

export const recommendationReportQuerySchema = z.object({
  days: z.coerce.number().int().min(1).max(365).default(30),
});

const count = z.int();
/** `ctrPercent`: clicks for each impression. */
const counts = { impressions: count, clicks: count, addToCarts: count, ctrPercent: z.number() };
export const recommendationReportResponseSchema = z.object({
  days: count,
  totals: z.object({
    ...counts,
    addToCartPercent: z.number(),
    /** Everything customers did that was not about a recommendation. */
    behaviorSignals: count,
    sessions: count,
  }),
  byStrategy: z.array(z.object({ strategy, ...counts, addToCartPercent: z.number() })),
  bySurface: z.array(z.object({ surface, ...counts })),
  topProducts: z.array(
    z.object({
      productId: count,
      name: z.string(),
      slug: z.string(),
      brandName: z.string(),
      scale: z.string().nullable(),
      listPriceVnd: count,
      stock: count,
      ...counts,
    }),
  ),
  topSearches: z.array(z.object({ query: z.string(), count })),
});
export type RecommendationReportDto = z.output<typeof recommendationReportResponseSchema>;
