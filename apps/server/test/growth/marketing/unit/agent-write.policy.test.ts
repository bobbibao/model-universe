import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { AGENT_MARKETING_ROUTES, type AgentMarketingRoute } from '#modules/growth/marketing/index.js';
import { decideWrite, type IMarketingState } from '#modules/growth/marketing/domain/agent/agent-write.policy.js';
import type { AdStatus } from '#modules/growth/marketing/domain/ads/ad.entity.js';
import type { AdPlatformName } from '#modules/growth/marketing/domain/shared/capability.js';
import type { CampaignStatus } from '#modules/growth/marketing/domain/campaigns/marketing-campaign.js';

// The same cases today's shop and the agent itself are held to.

const moment = z.string().transform((text) => new Date(text));
const mode = z.enum(['off', 'shadow', 'ask', 'auto_low']);
const stateSchema = z.object({
  now: moment,
  settings: z.object({
    'growth.enabled': z.boolean().default(true),
    'growth.caps': z
      .object({ per_campaign_vnd: z.int().default(3_000_000), per_day_vnd: z.int().default(500_000) })
      .prefault({}),
    autonomy: z
      .object({
        promotion: mode.default('ask'),
        facebook_post: mode.default('shadow'),
        ads_meta: mode.default('shadow'),
        ads_google: mode.default('shadow'),
        ads_tiktok: mode.default('shadow'),
      })
      .prefault({}),
  }),
  products: z.array(z.object({ sku: z.string() })),
  campaigns: z.array(z.object({ ref: z.string(), budget_vnd: z.int(), status: z.string() })),
  ads: z.array(
    z.object({
      ref: z.string(),
      campaign_ref: z.string().nullable(),
      platform: z.string(),
      status: z.string(),
      daily_budget_vnd: z.int(),
      total_budget_vnd: z.int(),
      ends_at: moment,
    }),
  ),
  posts: z.array(z.object({ ref: z.string(), at: moment })),
  assets: z.array(z.object({ id: z.int(), kind: z.enum(['image', 'video']) })),
  budget: z.object({ cap_vnd: z.int(), reserved_vnd: z.int(), spent_vnd: z.int() }),
  measured_platforms: z.array(z.string()),
});
const fileSchema = z.object({
  base: z.record(z.string(), z.unknown()),
  vectors: z.array(
    z.object({
      name: z.string(),
      endpoint: z.string(),
      path: z.object({ ref: z.string().default('') }),
      body: z.unknown(),
      grant: z.boolean(),
      state: z.record(z.string(), z.unknown()),
      expect: z.object({ status: z.int(), code: z.string().optional(), reason: z.string().optional() }),
    }),
  ),
});

const url = new URL('../../../../../../packages/contracts/test-vectors/limits/requests.json', import.meta.url);
const { base, vectors } = fileSchema.parse(JSON.parse(readFileSync(url, 'utf8')));
const isMarketing = (route: string): route is AgentMarketingRoute => route in AGENT_MARKETING_ROUTES;

const stateOf = (changes: object): IMarketingState => {
  const state = stateSchema.parse({ ...base, ...changes });
  const { settings, budget } = state;
  return {
    now: state.now,
    settings: {
      isAgentEnabled: settings['growth.enabled'],
      perCampaignCapVnd: settings['growth.caps'].per_campaign_vnd,
      perDayCapVnd: settings['growth.caps'].per_day_vnd,
      modes: settings.autonomy,
    },
    campaigns: state.campaigns.map((campaign) => ({
      ref: campaign.ref,
      budgetVnd: campaign.budget_vnd,
      status: campaign.status as CampaignStatus,
    })),
    ads: state.ads.map((ad) => ({
      ref: ad.ref,
      campaignRef: ad.campaign_ref,
      platform: ad.platform as AdPlatformName,
      status: ad.status as AdStatus,
      dailyBudgetVnd: ad.daily_budget_vnd,
      totalBudgetVnd: ad.total_budget_vnd,
      endsAt: ad.ends_at,
    })),
    posts: state.posts,
    assets: state.assets,
    knownSkus: new Set(state.products.map(({ sku }) => sku)),
    budget: { capVnd: budget.cap_vnd, reservedVnd: budget.reserved_vnd, spentVnd: budget.spent_vnd },
    measuredPlatforms: new Set(state.measured_platforms as AdPlatformName[]),
  };
};

const STATUS_OF = {
  agent_disabled: 403,
  approval_required: 403,
  not_found: 404,
  overlap: 409,
  budget_exceeded: 409,
  limit_exceeded: 422,
} as const;

const cases = vectors.flatMap(({ endpoint, ...vector }) => (isMarketing(endpoint) ? [{ ...vector, endpoint }] : []));

describe('the writes of the agent', () => {
  it('are held against every shared case', () => {
    expect(cases.length).toBeGreaterThan(50);
  });

  it.each(cases)('$name', ({ endpoint, path, body, grant, state, expect: expected }) => {
    const parsed = AGENT_MARKETING_ROUTES[endpoint](path.ref).safeParse(body);
    if (!parsed.success) {
      expect({ status: 400, code: 'invalid_request' }).toEqual(expected);
      return;
    }
    const decision = decideWrite(parsed.data, stateOf(state), grant);
    if (decision.isAllowed) {
      expect({ status: 200 }).toEqual(expected);
      return;
    }
    const { code, reason } = decision.refusal;
    expect({ status: STATUS_OF[code], code, reason }).toMatchObject(expected);
  });

  it('say how they were approved', () => {
    const pause = AGENT_MARKETING_ROUTES['marketing/ads/{ref}/pause']('ad1').parse({});
    const ad = {
      ref: 'ad1',
      campaign_ref: null,
      platform: 'meta',
      status: 'active',
      daily_budget_vnd: 100_000,
      total_budget_vnd: 500_000,
      ends_at: '2026-10-06T03:00:00Z',
    };
    const switchedOff = stateOf({ ads: [ad], settings: { 'growth.enabled': false } });
    expect(decideWrite(pause, switchedOff, false)).toEqual({
      isAllowed: true,
      approval: 'protective',
      capabilities: ['ads_meta'],
    });
  });

  it.each(['Neme 2M9', 'Neme 5m4', 'Neme – 1.435.500đ', 'Neme 650K'])('never post "%s" without a person', (message) => {
    const post = AGENT_MARKETING_ROUTES['marketing/posts']().parse({ ref: 'post-1', message, link_path: '/' });
    const autonomous = stateOf({ settings: { autonomy: { facebook_post: 'auto_low' } } });
    expect(decideWrite(post, autonomous, false)).toMatchObject({ isAllowed: false });
  });

  it.each(['//elsewhere.example/x', 'https://elsewhere.example', '/a b', '/\\elsewhere.example'])(
    'never link to %s',
    (link) => {
      const post = { ref: 'post-1', message: 'Hello', link_path: link };
      expect(AGENT_MARKETING_ROUTES['marketing/posts']().safeParse(post).success).toBe(false);
    },
  );
});
