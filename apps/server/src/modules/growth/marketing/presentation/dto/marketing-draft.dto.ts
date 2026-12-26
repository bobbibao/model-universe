import { z } from 'zod';
import { pageQueryFields } from '#platform/http/request.schema.js';
import { TEXT_LIMITS } from '../../domain/ads/ad-content.js';
import { MAX_AD_DAYS, MAX_BUDGET_VND } from '../../domain/ads/budget.policy.js';
import { MARKETING_CHANNELS } from '../../domain/drafts/marketing-draft.js';
import { AD_STATUSES, CAMPAIGN_STATUSES, linkPathSchema, POST_STATUSES } from './marketing.dto.js';

/** A box of the form that may still be empty. */
const box = (max: number) => z.string().trim().max(max).default('');
const lines = ({ items, length }: { readonly items: number; readonly length: number }) =>
  z
    .array(z.string().trim().max(length))
    .max(items)
    .default([])
    .transform((written) => written.filter(Boolean));
const moment = z.iso
  .datetime({ offset: true })
  .transform((text) => new Date(text))
  .nullable()
  .default(null);
const unique = (values: readonly unknown[]) => new Set(values).size === values.length;

/** Strict, so that a misspelled field is not lost without a word. */
export const saveDraftSchema = z.strictObject({
  name: z.string().trim().min(1).max(255),
  channel: z.enum(MARKETING_CHANNELS),
  objective: z.enum(['traffic', 'conversions']).default('traffic'),
  brief: box(3_000),
  audience: box(1_000),
  tone: box(300),
  linkPath: linkPathSchema.default('/'),
  skus: z.array(z.string().min(1).max(255)).max(100).refine(unique, 'Name each product once.').default([]),
  /** `product:<sku>`, `image:<id>` or `asset:<id>`, the first one first. */
  mediaKeys: z
    .array(
      z
        .string()
        .max(280)
        .regex(/^(?:product:.+|(?:image|asset):[1-9]\d{0,8})$/, 'Choose a file from the list.'),
    )
    .max(100)
    .refine(unique, 'Choose each file once.')
    .default([]),
  scheduledAt: moment,
  startsAt: moment,
  dailyBudgetVnd: z.int().min(0).max(MAX_BUDGET_VND).default(100_000),
  durationDays: z.int().min(1).max(MAX_AD_DAYS).default(7),
  message: box(5_000),
  headline: box(TEXT_LIMITS.headline),
  primaryText: box(TEXT_LIMITS.primaryText),
  headlines: lines(TEXT_LIMITS.headlines),
  descriptions: lines(TEXT_LIMITS.descriptions),
  keywords: lines(TEXT_LIMITS.keywords),
  adText: box(TEXT_LIMITS.adText),
});
export type SaveDraftDto = z.output<typeof saveDraftSchema>;

export const listDraftsSchema = z.object(pageQueryFields);
export type ListDraftsDto = z.output<typeof listDraftsSchema>;

const texts = z.array(z.string());
export const draftResponseSchema = z.object({
  id: z.int(),
  ref: z.string(),
  createdByUserId: z.int(),
  status: z.enum(['draft', 'submitted']),
  content: z.object({
    name: z.string(),
    channel: z.enum(MARKETING_CHANNELS),
    objective: z.enum(['traffic', 'conversions']),
    brief: z.string(),
    audience: z.string(),
    tone: z.string(),
    linkPath: z.string(),
    skus: texts,
    mediaKeys: texts,
    scheduledAt: z.iso.datetime().nullable(),
    startsAt: z.iso.datetime().nullable(),
    dailyBudgetVnd: z.int(),
    durationDays: z.int(),
    message: z.string(),
    headline: z.string(),
    primaryText: z.string(),
    headlines: texts,
    descriptions: texts,
    keywords: texts,
    adText: z.string(),
  }),
  updatedAt: z.iso.datetime(),
  /** What became of it; `null` until it was sent. */
  campaignStatus: z.enum(CAMPAIGN_STATUSES).nullable(),
  adStatus: z.enum(AD_STATUSES).nullable(),
  postStatus: z.enum(POST_STATUSES).nullable(),
  externalId: z.string().nullable(),
});

export const draftPageResponseSchema = z.object({
  items: z.array(draftResponseSchema),
  page: z.int(),
  perPage: z.int(),
  total: z.int(),
});
