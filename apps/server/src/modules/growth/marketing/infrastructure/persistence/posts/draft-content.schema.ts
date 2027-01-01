import { z } from 'zod';
import { type IDraftContent, MARKETING_CHANNELS } from '../../../domain/posts/marketing-draft.js';

const text = z.string().default('');
const texts = z.array(z.string()).default([]);
const time = z.coerce.date().nullish();

/** A stored draft. Older ones of the first shop name one product and one file instead of lists. */
const storedDraftSchema = z
  .object({
    name: text,
    channel: z.enum(MARKETING_CHANNELS),
    objective: z.enum(['traffic', 'conversions']).default('traffic'),
    brief: text,
    audience: text,
    tone: text,
    linkPath: z.string().default('/'),
    sku: text,
    assetId: z.int().nullish(),
    skus: z.array(z.string()).optional(),
    mediaKeys: z.array(z.string()).optional(),
    scheduledAt: time,
    startsAt: time,
    dailyBudgetVnd: z.int(),
    durationDays: z.int(),
    message: text,
    headline: text,
    primaryText: text,
    headlines: texts,
    descriptions: texts,
    keywords: texts,
    adText: text,
  })
  .transform(({ sku, assetId, skus, mediaKeys, scheduledAt, startsAt, ...draft }): IDraftContent => {
    const olderSkus = sku ? [sku] : [];
    const olderMedia = assetId ? [`asset:${assetId}`] : olderSkus.map((product) => `product:${product}`);
    return {
      ...draft,
      skus: skus ?? olderSkus,
      mediaKeys: mediaKeys ?? olderMedia,
      scheduledAt: scheduledAt ?? null,
      startsAt: startsAt ?? null,
    };
  });

export const readDraftContent = (stored: unknown): IDraftContent => storedDraftSchema.parse(stored);
