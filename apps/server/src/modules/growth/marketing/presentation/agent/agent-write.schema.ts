import { z } from 'zod';
import { missingContent, TEXT_LIMITS } from '../../domain/ads/ad-content.js';
import type { AgentWrite } from '../../domain/agent/agent-write.js';
import { MAX_AD_DAYS, MAX_BUDGET_VND, MIN_DAILY_BUDGET_VND } from '../../domain/ads/budget.policy.js';
import { AD_PLATFORMS, AGENT_CAPABILITIES, GROWTH_CAPABILITIES } from '../../domain/shared/capability.js';
import type { IMeasuredOutcome } from '../../domain/campaigns/outcome.js';
import { linkPathSchema, refSchema } from '../dto/marketing.dto.js';

// The bodies of `marketing/*` in the Agent API (packages/contracts/openapi/web-agent-api.yaml), as the agent sends them.

const moment = z.iso
  .datetime({ offset: true })
  .transform((text) => new Date(text))
  .nullish()
  .transform((at) => at ?? null);
const optional = <TSchema extends z.ZodType>(schema: TSchema) => schema.nullish().transform((value) => value ?? null);
const text = (max: number) => z.string().min(1).max(max);
const texts = ({ items, length }: { readonly items: number; readonly length: number }) =>
  optional(z.array(text(length)).max(items)).transform((written) => written ?? []);
const dailyBudget = z.int().min(MIN_DAILY_BUDGET_VND).max(MAX_BUDGET_VND);
const media = { sku: optional(text(255)), asset_id: optional(z.int().min(1)) };

const campaignSchema = z
  .strictObject({
    ref: z.string().regex(/^ag-[a-z0-9]{8}-[a-z0-9_-]{1,40}$/),
    name: text(255),
    objective: z.enum(['sales', 'traffic', 'awareness', 'clearance']),
    channels: z
      .array(z.enum(GROWTH_CAPABILITIES))
      .min(1)
      .refine((channels) => new Set(channels).size === channels.length, 'Name each channel once.'),
    thread_id: optional(text(64)),
    starts_at: moment,
    duration_days: z.int().min(1).max(90),
    budget_vnd: optional(z.int().min(0).max(MAX_BUDGET_VND)),
  })
  .transform(
    ({
      thread_id: threadId,
      starts_at: startsAt,
      duration_days: days,
      budget_vnd: budget,
      ...campaign
    }): AgentWrite => ({
      kind: 'create_campaign',
      campaign: { ...campaign, threadId, startsAt, days, budgetVnd: budget ?? 0 },
    }),
  );

const postSchema = z
  .strictObject({
    ref: refSchema,
    campaign_ref: optional(text(64)),
    message: text(5_000),
    link_path: optional(linkPathSchema),
    scheduled_at: moment,
    ...media,
  })
  .transform((post): AgentWrite => ({
    kind: 'create_post',
    post: {
      ref: post.ref,
      campaignRef: post.campaign_ref,
      message: post.message,
      linkPath: post.link_path,
      scheduledAt: post.scheduled_at,
      sku: post.sku,
      assetId: post.asset_id,
    },
  }));

const adSchema = z
  .strictObject({
    ref: refSchema,
    campaign_ref: text(64),
    platform: z.enum(AD_PLATFORMS),
    objective: optional(z.enum(['traffic', 'conversions'])),
    daily_budget_vnd: dailyBudget,
    duration_days: z.int().min(1).max(MAX_AD_DAYS),
    starts_at: moment,
    link_path: linkPathSchema,
    headline: optional(text(TEXT_LIMITS.headline)),
    primary_text: optional(text(TEXT_LIMITS.primaryText)),
    headlines: texts(TEXT_LIMITS.headlines),
    descriptions: texts(TEXT_LIMITS.descriptions),
    keywords: texts(TEXT_LIMITS.keywords),
    ad_text: optional(text(TEXT_LIMITS.adText)),
    ...media,
  })
  .transform((ad) => ({
    ref: ad.ref,
    campaignRef: ad.campaign_ref,
    platform: ad.platform,
    objective: ad.objective ?? ('traffic' as const),
    dailyBudgetVnd: ad.daily_budget_vnd,
    days: ad.duration_days,
    startsAt: ad.starts_at,
    linkPath: ad.link_path,
    sku: ad.sku,
    assetId: ad.asset_id,
    texts: {
      headline: ad.headline,
      primaryText: ad.primary_text,
      headlines: ad.headlines,
      descriptions: ad.descriptions,
      keywords: ad.keywords,
      adText: ad.ad_text,
    },
  }))
  .superRefine((ad, context) => {
    // A product has photos but no video.
    const hasMedia = ad.assetId !== null || (ad.sku !== null && ad.platform !== 'tiktok');
    const missing = missingContent(ad.platform, ad.texts, hasMedia);
    if (missing) context.addIssue({ code: 'custom', message: missing });
  })
  .transform((ad): AgentWrite => ({ kind: 'create_ad', ad }));

/** The routes of the Agent API that change marketing. `ref`: of the ad in the path. */
export const AGENT_MARKETING_ROUTES = {
  'marketing/campaigns': () => campaignSchema,
  'marketing/posts': () => postSchema,
  'marketing/ads': () => adSchema,
  'marketing/ads/{ref}/activate': (adRef) =>
    z.strictObject({}).transform((): AgentWrite => ({ kind: 'activate_ad', adRef })),
  'marketing/ads/{ref}/pause': (adRef) =>
    z
      .strictObject({ reason: z.string().max(2_000).nullish() })
      .transform((): AgentWrite => ({ kind: 'pause_ad', adRef })),
  'marketing/ads/{ref}/budget': (adRef) =>
    z.strictObject({ daily_budget_vnd: dailyBudget }).transform(({ daily_budget_vnd: dailyBudgetVnd }): AgentWrite => ({
      kind: 'change_budget',
      adRef,
      dailyBudgetVnd,
    })),
  'marketing/ads/{ref}/optimization': (adRef) =>
    z
      .strictObject({ objective: z.enum(['traffic', 'conversions']) })
      .transform(({ objective }): AgentWrite => ({ kind: 'change_objective', adRef, objective })),
} as const satisfies Readonly<Record<string, (ref: string) => z.ZodType<AgentWrite>>>;
export type AgentMarketingRoute = keyof typeof AGENT_MARKETING_ROUTES;

/** `POST /marketing/outcomes` of the Agent API. */
export const agentOutcomeSchema = z
  .strictObject({
    thread_id: text(64),
    campaign_ref: optional(text(64)),
    capability: z.enum(AGENT_CAPABILITIES),
    verdict: z.enum(['positive', 'negative', 'inconclusive']),
    incremental_revenue_vnd: optional(z.int()),
    incremental_profit_vnd: optional(z.int()),
    spend_vnd: optional(z.int().min(0)),
    confidence: optional(z.number().min(0).max(1)),
    measured_at: z.iso.datetime({ offset: true }).transform((at) => new Date(at)),
    details: optional(z.record(z.string(), z.unknown())),
  })
  .transform((outcome): IMeasuredOutcome => ({
    threadId: outcome.thread_id,
    campaignRef: outcome.campaign_ref,
    capability: outcome.capability,
    verdict: outcome.verdict,
    incrementalRevenueVnd: outcome.incremental_revenue_vnd ?? 0,
    incrementalProfitVnd: outcome.incremental_profit_vnd ?? 0,
    spendVnd: outcome.spend_vnd ?? 0,
    confidence: outcome.confidence,
    measuredAt: outcome.measured_at,
    details: outcome.details,
  }));
