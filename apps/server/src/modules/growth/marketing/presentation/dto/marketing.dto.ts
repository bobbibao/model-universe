import { z } from 'zod';
import { pageQueryFields } from '#platform/http/request.schema.js';
import { AD_PLATFORMS, GROWTH_CAPABILITIES } from '../../domain/shared/capability.js';

export const CAMPAIGN_STATUSES = ['draft', 'active', 'paused', 'ended', 'reverted'] as const;
export const AD_STATUSES = ['creating', 'paused', 'active', 'ended', 'reverted'] as const;
export const POST_STATUSES = ['publishing', 'scheduled', 'published', 'unconfirmed', 'removed', 'failed'] as const;

/** A page of the shop: never another site, and never an address that starts with `//`. */
export const linkPathSchema = z
  .string()
  .trim()
  .max(500)
  .regex(/^\/(?!\/)[^\s\\]*$/, 'Use a path in the shop, such as /shop.');

/** The reference of a campaign or an ad in a path. */
export const refSchema = z.string().regex(/^[a-z0-9][a-z0-9_-]{2,63}$/, 'This is not a reference.');

export const listCampaignsSchema = z.object(pageQueryFields);
export type ListCampaignsDto = z.output<typeof listCampaignsSchema>;

const file = { url: z.string() };
export const assetResponseSchema = z.object({
  id: z.int(),
  kind: z.enum(['image', 'video']),
  title: z.string(),
  ...file,
});

const mode = z.enum(['off', 'fake', 'live']);
export const optionsResponseSchema = z.object({
  assets: z.array(assetResponseSchema),
  products: z.array(
    z.object({
      id: z.int(),
      sku: z.string(),
      name: z.string(),
      imageUrl: z.string(),
      listPriceVnd: z.int(),
      images: z.array(z.object({ id: z.int(), ...file })),
    }),
  ),
  modes: z.object({ facebook: mode, meta: mode, google: mode, tiktok: mode }),
});

export const stoppedAdsResponseSchema = z.object({
  stoppedAds: z.int(),
  /** The server goes on asking their platform every minute. */
  unconfirmedAds: z.int(),
});

export const endedCampaignResponseSchema = stoppedAdsResponseSchema.extend({
  endedCoupons: z.int(),
  endedDiscounts: z.int(),
});

const moment = z.iso.datetime().nullable();
export const campaignPageResponseSchema = z.object({
  items: z.array(
    z.object({
      ref: z.string(),
      name: z.string(),
      kind: z.enum(['promotion', 'content', 'ads', 'mixed']),
      objective: z.enum(['sales', 'traffic', 'awareness', 'clearance']),
      status: z.enum(CAMPAIGN_STATUSES),
      channels: z.array(z.enum(GROWTH_CAPABILITIES)),
      startsAt: moment,
      endsAt: moment,
      budgetVnd: z.int(),
      threadId: z.string().nullable(),
      ads: z.array(
        z.object({
          ref: z.string(),
          platform: z.enum(AD_PLATFORMS),
          status: z.enum(AD_STATUSES),
          objective: z.enum(['traffic', 'conversions']),
          dailyBudgetVnd: z.int(),
          totalBudgetVnd: z.int(),
          spentVnd: z.int(),
          endsAt: moment,
        }),
      ),
      posts: z.array(
        z.object({
          ref: z.string(),
          status: z.enum(POST_STATUSES),
          at: moment,
          link: z.string().nullable(),
        }),
      ),
      coupons: z.array(z.object({ code: z.string(), percent: z.int(), isUsable: z.boolean() })),
      activeDiscounts: z.int(),
    }),
  ),
  page: z.int(),
  perPage: z.int(),
  total: z.int(),
  activeAds: z.int(),
});

export const scorecardResponseSchema = z.object({
  /** `YYYY-MM`. */
  month: z.string(),
  revenueVnd: z.int(),
  targetVnd: z.int().nullable(),
  paceVnd: z.int().nullable(),
  attributedRevenueVnd: z.int(),
  incrementalProfitVnd: z.int(),
  outcomes: z.object({
    positive: z.int().optional(),
    negative: z.int().optional(),
    inconclusive: z.int().optional(),
  }),
  spendVnd: z.int(),
  adCapVnd: z.int(),
  platforms: z.array(
    z.object({
      platform: z.enum(AD_PLATFORMS),
      spendVnd: z.int(),
      conversionValueVnd: z.int(),
      returnOnSpend: z.number().nullable(),
    }),
  ),
});
