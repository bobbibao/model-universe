import { z } from 'zod';

const weight = z.number().min(0).max(100);
export const recommendationSettingsSchema = z.object({
  isEnabled: z.boolean(),
  /** What counts how much; only their proportion matters. */
  weights: z.object({
    relevance: weight,
    preference: weight,
    cooccurrence: weight,
    popularity: weight,
    business: weight,
  }),
  /** How many of one brand and scale a mixed group shows before others. */
  maxPerBrandScale: z.int().min(1).max(8),
  preferInStockPreowned: z.boolean(),
  /** A cheaper alternative costs at most this share of the product. */
  budgetRatio: z.number().min(0.5).max(0.95),
  defaultLimit: z.int().min(1).max(12),
  enableFreeshipGapAddons: z.boolean(),
});
export type RecommendationSettings = z.output<typeof recommendationSettingsSchema>;

export const DEFAULT_RECOMMENDATION_SETTINGS: RecommendationSettings = {
  isEnabled: true,
  weights: { relevance: 35, preference: 25, cooccurrence: 20, popularity: 10, business: 10 },
  maxPerBrandScale: 2,
  preferInStockPreowned: true,
  budgetRatio: 0.85,
  defaultLimit: 10,
  enableFreeshipGapAddons: true,
};
