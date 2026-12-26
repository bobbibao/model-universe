import sharp from 'sharp';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { UNIT_OF_WORK, type IUnitOfWork } from '#common/application/unit-of-work.interface.js';
import { addDays, businessDay } from '#common/domain/business-day.js';
import {
  AGENT_MARKETING_ROUTES,
  type AgentMarketingRoute,
  agentOutcomeSchema,
  type AgentUndo,
} from '#modules/growth/marketing/index.js';
import { PlatformError } from '#modules/growth/marketing/domain/shared/platform.error.js';
import { addProduct } from '#test/fakes/product-rows.js';
import { insertRow } from '#test/support/insert-row.js';
import { ADMIN_ID, type MarketingTestbed, startMarketing } from '../marketing-testbed.js';

const DAY_MS = 86_400_000;
const CAMPAIGN = 'ag-1234abcd-o1';
const AD = `${CAMPAIGN}-meta`;
const TODAY = businessDay(new Date());
const refused = new PlatformError('Meta', 'Not allowed', { isRefused: true });

let bed: MarketingTestbed;
let productId: number;
beforeAll(async () => {
  bed = await startMarketing();
  productId = await addProduct(bed.sequelize, { sku: 'KIT-1' });
});
afterAll(() => bed.app.close());
beforeEach(() => bed.reset());

const writeOf = (route: AgentMarketingRoute, body: object, ref = AD) => AGENT_MARKETING_ROUTES[route](ref).parse(body);
const apply = async (route: AgentMarketingRoute, body: object = {}, { isGranted = true, ref = AD } = {}) =>
  bed.facade.applyAgentWrite(writeOf(route, body, ref), isGranted, await bed.addRecord());
/** The way back of a write that has to go through. */
const applied = async (route: AgentMarketingRoute, body: object = {}): Promise<AgentUndo | null> => {
  const result = await apply(route, body);
  expect(result).toMatchObject({ isApplied: true });
  return result.isApplied ? result.undo : null;
};
const undo = async (way: AgentUndo | null) => bed.facade.undoAgentWrite(way!);

const campaignBody = {
  ref: CAMPAIGN,
  name: 'Autumn',
  objective: 'sales',
  channels: ['facebook_post', 'ads_meta'],
  duration_days: 10,
  budget_vnd: 2_000_000,
};
const adBody = {
  ref: AD,
  campaign_ref: CAMPAIGN,
  platform: 'meta',
  daily_budget_vnd: 200_000,
  duration_days: 5,
  link_path: '/shop',
  headline: 'New kits',
  primary_text: 'They fit well.',
  sku: 'KIT-1',
};
const addAd = async () => {
  await applied('marketing/campaigns', campaignBody);
  return applied('marketing/ads', adBody);
};
const ad = async () =>
  (
    await bed.select<object>(
      `SELECT status, objective, external_id AS "externalId", daily_budget_vnd AS "dailyVnd",
              total_budget_vnd AS "totalVnd" FROM marketing.ad_campaign WHERE ref = '${AD}'`,
    )
  )[0];

describe('the approvals of today', () => {
  it('let nothing through that nobody allowed', async () => {
    expect(await apply('marketing/campaigns', campaignBody, { isGranted: false })).toMatchObject({
      isApplied: false,
      refusal: { code: 'approval_required', reason: 'shadow' },
    });
    expect(await bed.select('SELECT ref FROM marketing.marketing_campaign')).toEqual([]);
  });

  it('are waived only by the modes of the owner, inside the low caps', async () => {
    await bed.saveSetting('autonomy', { facebook_post: 'auto_low', ads_meta: 'auto_low' });
    const small = { ...campaignBody, budget_vnd: 1_000_000 };
    expect(await apply('marketing/campaigns', small, { isGranted: false })).toMatchObject({
      isApplied: true,
      approval: 'auto_low',
      capabilities: ['facebook_post', 'ads_meta'],
    });
    // The first ad on a platform always needs a person.
    expect(await apply('marketing/ads', adBody, { isGranted: false })).toMatchObject({
      refusal: { code: 'approval_required', reason: 'above_low_caps' },
    });
    const outcome = {
      thread_id: 't',
      capability: 'ads_meta',
      verdict: 'positive',
      measured_at: new Date().toISOString(),
    };
    await bed.app
      .get<IUnitOfWork>(UNIT_OF_WORK)
      .run((transaction) => bed.facade.recordOutcome(agentOutcomeSchema.parse(outcome), transaction));
    expect(await apply('marketing/ads', adBody, { isGranted: false })).toMatchObject({ isApplied: true });
  });

  it('do not count while the owner has the agent switched off, except for what protects the shop', async () => {
    const created = await addAd();
    await applied('marketing/ads/{ref}/activate');
    await bed.saveSetting('growth.enabled', false);
    expect(await apply('marketing/ads', { ...adBody, ref: 'another-ad' })).toMatchObject({
      refusal: { code: 'agent_disabled' },
    });
    expect(await bed.facade.checkAgentWrite(writeOf('marketing/ads/{ref}/activate', {}), true)).toMatchObject({
      isAllowed: false,
    });
    expect(await apply('marketing/ads/{ref}/pause', {}, { isGranted: false })).toMatchObject({
      isApplied: true,
      approval: 'protective',
    });
    expect(await undo(created)).toBe(`ad ${AD} stopped; 1000000 VND released`);
  });
});

describe('a post of the agent', () => {
  it('shows the first photo of its product and can be taken back', async () => {
    await applied('marketing/campaigns', campaignBody);
    const body = { ref: 'post-one', campaign_ref: CAMPAIGN, message: 'New', link_path: '/shop', sku: 'KIT-1' };
    const way = await applied('marketing/posts', body);
    expect(bed.page.posts).toMatchObject([
      {
        imageUrls: ['https://shop.example/rx-78-2.webp'],
        link: expect.stringContaining(`utm_campaign=${CAMPAIGN}`) as string,
      },
    ]);
    expect(await apply('marketing/posts', { ...body, ref: 'post-two' })).toMatchObject({
      refusal: { code: 'limit_exceeded', reason: 'frequency' },
    });
    expect(await undo(way)).toBe('post post-one deleted from the Page');
    expect(await undo(way)).toBe('post post-one already removed');
    expect(bed.page.calls.map(([method]) => method)).toEqual(['publish', 'remove']);
  });

  it('carries the price on its photo', async () => {
    const photo = sharp({ create: { width: 200, height: 150, channels: 3, background: '#203040' } });
    bed.remotePhotos.set('https://shop.example/rx-78-2.webp', await photo.png().toBuffer());
    await applied('marketing/campaigns', campaignBody);
    await applied('marketing/posts', { ref: 'post-one', campaign_ref: CAMPAIGN, message: 'New', sku: 'KIT-1' });
    bed.remotePhotos.clear();
    expect(bed.page.posts[0]?.imageUrls).toEqual([expect.stringContaining('https://media.example/shared/')]);
  });
});

describe('an ad of the agent', () => {
  it('keeps the limits of the campaign and the month', async () => {
    await addAd();
    expect(await apply('marketing/ads', { ...adBody, ref: 'second-ad', duration_days: 6 })).toMatchObject({
      refusal: { code: 'limit_exceeded', reason: 'per_campaign_cap' },
    });
    await bed.saveSetting('growth.caps', {
      monthly_ad_cap_vnd: 1_500_000,
      per_campaign_vnd: 3_000_000,
      per_day_vnd: 500_000,
    });
    expect(await apply('marketing/ads', { ...adBody, ref: 'second-ad' })).toMatchObject({
      refusal: { code: 'budget_exceeded', reason: 'monthly_cap' },
    });
    expect(await bed.budget()).toMatchObject({ reservedVnd: 1_000_000, spentVnd: 0 });
  });

  it('changes its budget and gets the old one back', async () => {
    await addAd();
    const raised = await applied('marketing/ads/{ref}/budget', { daily_budget_vnd: 300_000 });
    expect(await ad()).toMatchObject({ dailyVnd: 300_000, totalVnd: 1_500_000 });
    expect(await bed.budget()).toMatchObject({ reservedVnd: 1_500_000 });
    await undo(raised);
    expect(await ad()).toMatchObject({ dailyVnd: 200_000, totalVnd: 1_000_000 });
    expect(await applied('marketing/ads/{ref}/budget', { daily_budget_vnd: 100_000 })).toBeNull();
    expect(await ad()).toMatchObject({ dailyVnd: 100_000, totalVnd: 500_000 });
    expect(await bed.budget()).toMatchObject({ reservedVnd: 500_000 });
    expect(bed.platforms.meta.calls.slice(1).map(([, , detail]) => detail)).toEqual([300_000, 200_000, 100_000]);
  });

  it('keeps its budget when the platform does not change it', async () => {
    await addAd();
    bed.platforms.meta.before = () => Promise.reject(refused);
    for (const daily of [300_000, 100_000]) {
      await expect(apply('marketing/ads/{ref}/budget', { daily_budget_vnd: daily })).rejects.toBe(refused);
      expect(await ad()).toMatchObject({ dailyVnd: 200_000, totalVnd: 1_000_000 });
      expect(await bed.budget()).toMatchObject({ reservedVnd: 1_000_000 });
    }
  });

  it('gets a new campaign for another objective, which delivers when the old one did', async () => {
    await addAd();
    await applied('marketing/ads/{ref}/activate');
    const way = await applied('marketing/ads/{ref}/optimization', { objective: 'conversions' });
    const replaced = `meta:${AD}:conversions`;
    expect(await ad()).toMatchObject({ status: 'active', objective: 'conversions', externalId: replaced });
    expect(bed.platforms.meta.calls.at(-1)).toEqual(['activate', replaced]);
    expect(await undo(way)).toBe(`ad ${AD} back to traffic`);
    bed.platforms.meta.before = (method) => (method === 'objective' ? Promise.reject(refused) : undefined);
    await expect(apply('marketing/ads/{ref}/optimization', { objective: 'conversions' })).rejects.toBe(refused);
    expect(await ad()).toMatchObject({ status: 'paused', objective: 'traffic' });
  });

  it('is started and taken back', async () => {
    const created = await addAd();
    const started = await applied('marketing/ads/{ref}/activate');
    expect(await applied('marketing/ads/{ref}/activate')).toBeNull();
    expect(await undo(started)).toBe(`ad ${AD} paused`);
    expect(await undo(started)).toBe(`ad ${AD} is paused; left as is`);
    await undo(created);
    expect(await ad()).toMatchObject({ status: 'reverted' });
    expect(await undo(created)).toBe(`ad ${AD} already reverted`);
    expect(await undo({ kind: 'campaign', ref: CAMPAIGN })).toBe(`campaign ${CAMPAIGN} reverted`);
  });
});

describe('the control of the admins', () => {
  it('shows the campaigns of the agent, and ends one with everything in it', async () => {
    await addAd();
    await applied('marketing/ads/{ref}/activate');
    const times = { created_at: new Date(), updated_at: new Date() };
    await insertRow(bed.sequelize, 'loyalty.coupon', {
      code: 'AI-AUTUMN',
      title: 'AI-AUTUMN',
      source: 'agent',
      campaign_ref: CAMPAIGN,
      discount_percent: 10,
      start_date: new Date(Date.now() - DAY_MS),
      expiration_date: new Date(Date.now() + DAY_MS),
      ...times,
    });
    await insertRow(bed.sequelize, 'pricing.product_discount', {
      product_id: productId,
      percent: 10,
      starts_at: new Date(Date.now() - DAY_MS),
      ends_at: new Date(Date.now() + DAY_MS),
      campaign_ref: CAMPAIGN,
      ...times,
    });
    expect((await bed.get('campaigns')).body).toMatchObject({
      total: 1,
      activeAds: 1,
      items: [
        {
          ref: CAMPAIGN,
          kind: 'mixed',
          budgetVnd: 2_000_000,
          ads: [{ ref: AD, status: 'active', totalBudgetVnd: 1_000_000, spentVnd: 0 }],
          coupons: [{ code: 'AI-AUTUMN', percent: 10, isUsable: true }],
          activeDiscounts: 1,
        },
      ],
    });
    const ended = { endedCoupons: 1, endedDiscounts: 1, stoppedAds: 1, unconfirmedAds: 0 };
    expect((await bed.post(`campaigns/${CAMPAIGN}/end`)).body).toEqual(ended);
    expect((await bed.post(`campaigns/${CAMPAIGN}/end`)).body).toMatchObject({ endedCoupons: 0, stoppedAds: 0 });
    expect((await bed.get('campaigns')).body).toMatchObject({
      activeAds: 0,
      items: [{ status: 'ended', coupons: [{ isUsable: false }], activeDiscounts: 0 }],
    });
    expect((await bed.post('campaigns/ag-00000000-none/end')).status).toBe(404);
    expect(await apply('marketing/ads', { ...adBody, ref: 'late-ad' })).toMatchObject({
      refusal: { code: 'not_found' },
    });
  });

  it('pauses every ad of the agent at once', async () => {
    await addAd();
    await applied('marketing/ads/{ref}/activate');
    expect((await bed.post('ads/pause')).body).toEqual({ stoppedAds: 1, unconfirmedAds: 0 });
    expect(await ad()).toMatchObject({ status: 'paused' });
    expect(await bed.events()).toMatchObject([{ cause: 'agent_ads_paused', subject: null, byUserId: ADMIN_ID }]);
  });
});

describe('the numbers of the platforms', () => {
  const day = (spendVnd: number, date = TODAY) => ({
    date,
    impressions: 100,
    clicks: 10,
    spendVnd,
    conversions: 1,
    conversionValueVnd: 600_000,
  });

  it('are booked once, however often they are read', async () => {
    await addAd();
    await applied('marketing/ads/{ref}/activate');
    bed.platforms.meta.days = [day(150_000)];
    expect(await bed.facade.syncMetrics()).toMatchObject({ syncedAds: 1, pausedAds: 0, failed: [] });
    await bed.facade.syncMetrics();
    bed.platforms.meta.days = [day(180_000)];
    await bed.facade.syncMetrics();
    expect(await bed.budget()).toEqual({ capVnd: 10_000_000, reservedVnd: 1_000_000, spentVnd: 180_000 });
    expect((await bed.get('scorecard')).body).toMatchObject({
      month: TODAY.slice(0, 7),
      spendVnd: 180_000,
      adCapVnd: 10_000_000,
      revenueVnd: 0,
      outcomes: {},
      platforms: [{ platform: 'meta', spendVnd: 180_000, conversionValueVnd: 600_000 }],
    });
    await bed.post(`campaigns/${CAMPAIGN}/end`);
    expect(await bed.budget()).toMatchObject({ reservedVnd: 180_000 });
  });

  it('end an ad that spent its budget, and say so when it was more', async () => {
    await addAd();
    await applied('marketing/ads/{ref}/activate');
    bed.platforms.meta.days = [day(1_050_000)];
    await bed.facade.syncMetrics();
    await bed.facade.syncMetrics();
    expect(await ad()).toMatchObject({ status: 'ended' });
    expect(bed.platforms.meta.calls.filter(([method]) => method === 'pause')).toHaveLength(1);
    expect(await bed.events()).toEqual([
      { cause: 'ad_overspent', subject: AD, adCount: 1, spentVnd: 1_050_000, limitVnd: 1_000_000, byUserId: null },
    ]);
  });

  it('pause every ad when the month spent more than its cap', async () => {
    await addAd();
    await applied('marketing/ads/{ref}/activate');
    bed.platforms.meta.days = [day(300_000)];
    await bed.saveSetting('growth.caps', {
      monthly_ad_cap_vnd: 250_000,
      per_campaign_vnd: 3_000_000,
      per_day_vnd: 500_000,
    });
    expect(await bed.facade.syncMetrics()).toMatchObject({ pausedAds: 1 });
    expect(await ad()).toMatchObject({ status: 'paused' });
    expect(await bed.events()).toMatchObject([
      { cause: 'month_overspent', subject: TODAY.slice(0, 7), spentVnd: 300_000, limitVnd: 250_000 },
    ]);
    expect(await bed.facade.syncMetrics()).toMatchObject({ pausedAds: 0 });
  });

  it('of one platform that is silent do not hold up the others', async () => {
    await addAd();
    await applied('marketing/ads/{ref}/activate');
    bed.platforms.meta.before = () => Promise.reject(refused);
    expect(await bed.facade.syncMetrics()).toMatchObject({ syncedAds: 0, failed: [AD] });
  });

  it('of a post are what was added since the days before', async () => {
    await applied('marketing/posts', { ref: 'post-one', message: 'New' });
    await insertRow(bed.sequelize, 'marketing.post_metric_daily', {
      post_ref: 'post-one',
      date: addDays(TODAY, -1),
      impressions: 100,
      clicks: 5,
      created_at: new Date(),
      updated_at: new Date(),
    });
    bed.page.totals = { impressions: 130, reach: 90, engagements: 4, clicks: 3 };
    expect(await bed.facade.syncMetrics()).toMatchObject({ syncedPosts: 1 });
    expect(
      await bed.select(
        `SELECT impressions, reach, engagements, clicks FROM marketing.post_metric_daily WHERE date = '${TODAY}'`,
      ),
    ).toEqual([{ impressions: 30, reach: 90, engagements: 4, clicks: 0 }]);
  });

  it('count a planned post as published from its time on', async () => {
    await applied('marketing/posts', {
      ref: 'post-later',
      message: 'New',
      scheduled_at: new Date(Date.now() + DAY_MS).toISOString(),
    });
    await bed.sequelize.query(`UPDATE marketing.marketing_post SET scheduled_at = now() - interval '1 minute'`);
    expect(await bed.facade.syncMetrics()).toMatchObject({ publishedPosts: 1 });
  });
});

it('asks for an approval again after two bad results in a row', async () => {
  const record = (verdict: string, measured_at: string) =>
    bed.app
      .get<IUnitOfWork>(UNIT_OF_WORK)
      .run((transaction) =>
        bed.facade.recordOutcome(
          agentOutcomeSchema.parse({ thread_id: 't', capability: 'ads_meta', verdict, measured_at }),
          transaction,
        ),
      );
  expect(await record('negative', '2026-10-01T00:00:00Z')).toBe(false);
  expect(await record('positive', '2026-10-02T00:00:00Z')).toBe(false);
  expect(await record('negative', '2026-10-03T00:00:00Z')).toBe(false);
  expect(await record('negative', '2026-10-04T00:00:00Z')).toBe(true);
});

it('never changes an entry of the budget', async () => {
  await addAd();
  await expect(bed.sequelize.query('UPDATE marketing.marketing_budget_entry SET amount_vnd = 1')).rejects.toThrow(
    'append-only',
  );
  await expect(bed.sequelize.query('DELETE FROM marketing.marketing_budget_entry')).rejects.toThrow('append-only');
});
