import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { text } from 'node:stream/consumers';
import { ConfigService } from '@nestjs/config';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { IAdDelivery, IAdSpec } from '#modules/growth/marketing/application/ads/ports/ad-platform.interface.js';
import type { IPagePost } from '#modules/growth/marketing/application/posts/ports/facebook-page.interface.js';
import { PlatformError } from '#modules/growth/marketing/domain/shared/platform.error.js';
import { FacebookGraphPage } from '#modules/growth/marketing/infrastructure/facebook/facebook-graph.page.js';
import { GoogleAdsPlatform } from '#modules/growth/marketing/infrastructure/google/google-ads.platform.js';
import { GoogleConversionAccount } from '#modules/growth/marketing/infrastructure/conversions/google-conversion.account.js';
import { MetaConversionAccount } from '#modules/growth/marketing/infrastructure/conversions/meta-conversion.account.js';
import { TiktokConversionAccount } from '#modules/growth/marketing/infrastructure/conversions/tiktok-conversion.account.js';
import {
  createAdPlatforms,
  createConversionAccounts,
  createFacebookPage,
} from '#modules/growth/marketing/infrastructure/marketing-accounts.js';
import { MetaAdsPlatform } from '#modules/growth/marketing/infrastructure/meta/meta-ads.platform.js';
import { TiktokAdsPlatform } from '#modules/growth/marketing/infrastructure/tiktok/tiktok-ads.platform.js';
import type { Env } from '#platform/config/env.schema.js';

// The requests the live accounts send, answered by a server of this test: nothing is posted and nothing is spent.

interface IRequest {
  readonly method: string;
  readonly path: string;
  readonly query: Readonly<Record<string, string>>;
  readonly headers: Readonly<Record<string, unknown>>;
  readonly body: Readonly<Record<string, unknown>>;
}
type Answer = object | { readonly status: number; readonly body: unknown };

let server: Server;
let baseUrl: string;
let requests: IRequest[];
/** By the end of the path; anything else is answered with an id made of it. */
let answers: Record<string, Answer>;

beforeAll(async () => {
  server = createServer((incoming, response) => {
    void (async () => {
      const url = new URL(incoming.url ?? '/', 'http://localhost');
      const written = await text(incoming);
      requests.push({
        method: incoming.method ?? '',
        path: url.pathname,
        query: Object.fromEntries(url.searchParams),
        headers: incoming.headers,
        body: written ? (JSON.parse(written) as Record<string, unknown>) : {},
      });
      const known = Object.entries(answers).find(([end]) => url.pathname.endsWith(end))?.[1];
      const answer = known ?? { id: `${url.pathname.split('/').at(-1)}-1` };
      const { status, body } = 'status' in answer ? answer : { status: 200, body: answer };
      response.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(body));
    })();
  });
  await new Promise<void>((resolve) => server.listen(0, resolve));
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => server.close());
beforeEach(() => {
  requests = [];
  answers = {};
});
const sent = () => requests.map(({ method, path }) => `${method} ${path}`);
const bodyOf = (end: string) => requests.find(({ path }) => path.endsWith(end))?.body;

const ad: IAdSpec = {
  ref: 'ad-1',
  name: 'ag-1 ad-1',
  objective: 'traffic',
  dailyBudgetVnd: 200_000,
  startsAt: new Date(Date.now() + 3_600_000),
  endsAt: new Date(Date.now() + 5 * 86_400_000),
  landingUrl: 'https://shop.example/?utm_campaign=ag-1',
  creative: {
    headline: 'New kits',
    primaryText: 'They fit well.',
    headlines: ['New kits', 'Fast delivery', 'Genuine'],
    descriptions: ['Many kits.', 'Seven days to return.'],
    keywords: ['gunpla', 'model kit'],
    adText: 'New kits are here',
    mediaUrl: 'https://shop.example/media.mp4',
  },
};
const delivery = (externalId: string): IAdDelivery => ({
  ref: ad.ref,
  ids: { externalId, platformData: {} },
  since: '2026-09-29',
  until: '2026-09-30',
  dailyBudgetVnd: 200_000,
  totalBudgetVnd: 1_000_000,
  activatedAt: new Date(),
  endsAt: ad.endsAt,
});

describe('Facebook', () => {
  const page = () => new FacebookGraphPage({ pageId: 'page', accessToken: 'secret', version: 'v24.0', baseUrl });
  const post: IPagePost = { message: 'Hello', link: 'https://shop.example/', imageUrls: [], scheduledAt: null };

  it('posts a text with its link', async () => {
    expect(await page().publish(post)).toBe('feed-1');
    expect(sent()).toEqual(['POST /v24.0/page/feed']);
    expect(requests[0]).toMatchObject({
      headers: { authorization: 'Bearer secret' },
      body: { message: 'Hello', link: 'https://shop.example/' },
    });
  });

  it('posts a photo with the link in its text, also for later', async () => {
    answers = { '/photos': { id: 'photo', post_id: 'page_photo' } };
    const scheduledAt = new Date('2026-10-02T03:00:00Z');
    expect(await page().publish({ ...post, imageUrls: ['https://a.example/1.png'], scheduledAt })).toBe('page_photo');
    expect(requests[0]!.body).toEqual({
      url: 'https://a.example/1.png',
      caption: 'Hello\nhttps://shop.example/',
      published: false,
      scheduled_publish_time: 1_790_910_000,
    });
  });

  it('posts several photos as one, and leaves nothing behind when one of them fails', async () => {
    const album = { ...post, imageUrls: ['https://a.example/1.png', 'https://a.example/2.png'] };
    expect(await page().publish(album)).toBe('feed-1');
    expect(bodyOf('/photos')).toMatchObject({ published: false, temporary: true });
    expect(bodyOf('/feed')).toMatchObject({
      attached_media: [{ media_fbid: 'photos-1' }, { media_fbid: 'photos-1' }],
    });

    requests = [];
    answers = { '/feed': { status: 400, body: { error: { message: 'Not allowed' } } } };
    await expect(page().publish(album)).rejects.toMatchObject({ message: 'Facebook: Not allowed', isRefused: true });
    expect(sent().slice(3)).toEqual(['DELETE /v24.0/photos-1', 'DELETE /v24.0/photos-1']);

    // Nobody knows whether this one is up, so its photos stay.
    requests = [];
    answers = { '/feed': { status: 502, body: 'Bad gateway' } };
    await expect(page().publish(album)).rejects.toMatchObject({ isRefused: false, isRetryable: true });
    expect(sent()).toHaveLength(3);
  });

  it('reads the numbers of a post', async () => {
    answers = {
      '/post': {
        reactions: { summary: { total_count: 4 } },
        comments: { summary: { total_count: 2 } },
        shares: { count: 1 },
        insights: {
          data: [
            { name: 'post_media_view', values: [{ value: 300 }] },
            { name: 'post_clicks', values: [{ value: 9 }] },
          ],
        },
      },
    };
    expect(await page().readTotals('post')).toEqual({ impressions: 300, reach: 0, clicks: 9, engagements: 7 });
  });
});

describe('Meta', () => {
  const meta = (pixelId?: string) =>
    new MetaAdsPlatform({
      accessToken: 'secret',
      adAccountId: '111',
      pageId: 'page',
      pixelId,
      version: 'v24.0',
      baseUrl,
    });

  it('creates a paused campaign with a budget in dong, in Vietnam', async () => {
    expect(await meta().createPaused(ad)).toEqual({
      externalId: 'campaigns-1',
      platformData: { adset_id: 'adsets-1', creative_id: 'adcreatives-1', ad_id: 'ads-1' },
    });
    expect(bodyOf('/act_111/campaigns')).toEqual({
      name: ad.name,
      objective: 'OUTCOME_TRAFFIC',
      status: 'PAUSED',
      special_ad_categories: [],
    });
    expect(bodyOf('/act_111/adsets')).toMatchObject({
      campaign_id: 'campaigns-1',
      daily_budget: 200_000,
      targeting: { geo_locations: { countries: ['VN'] } },
      end_time: ad.endsAt.toISOString(),
      optimization_goal: 'LINK_CLICKS',
    });
    expect(bodyOf('/act_111/adcreatives')).toMatchObject({
      object_story_spec: {
        page_id: 'page',
        link_data: {
          link: ad.landingUrl,
          message: 'They fit well.',
          name: 'New kits',
          picture: ad.creative.mediaUrl,
          call_to_action: { type: 'SHOP_NOW' },
        },
      },
    });
  });

  it('looks for buyers only with a pixel, and replaces the campaign for that', async () => {
    const forBuyers = { ...ad, objective: 'conversions' as const };
    await expect(meta().createPaused(forBuyers)).rejects.toBeInstanceOf(PlatformError);
    expect(requests).toEqual([]);
    const replaced = await meta('pixel').setObjective({ externalId: 'c1', platformData: {} }, forBuyers);
    expect(replaced.externalId).toBe('campaigns-1');
    expect(requests[0]).toMatchObject({ path: '/v24.0/c1', body: { status: 'PAUSED' } });
    expect(bodyOf('/adsets')).toMatchObject({
      optimization_goal: 'OFFSITE_CONVERSIONS',
      promoted_object: { pixel_id: 'pixel', custom_event_type: 'PURCHASE' },
    });
  });

  it('starts, stops, changes the budget and reads the days', async () => {
    const ids = { externalId: 'c1', platformData: { adset_id: 's1' } };
    await meta().activate(ids);
    await meta().pause(ids);
    await meta().setDailyBudget(ids, 300_000);
    expect(requests.map(({ path, body }) => [path, body])).toEqual([
      ['/v24.0/c1', { status: 'ACTIVE' }],
      ['/v24.0/c1', { status: 'PAUSED' }],
      ['/v24.0/s1', { daily_budget: 300_000 }],
    ]);
    const bought = (value: string) => [
      { action_type: 'link_click', value: '9' },
      { action_type: 'purchase', value },
    ];
    answers = {
      '/insights': {
        data: [
          {
            date_start: '2026-09-29',
            spend: '183456.4',
            impressions: '9000',
            clicks: '61',
            actions: bought('2'),
            action_values: bought('1250000'),
          },
          { date_start: '2026-09-30' },
        ],
      },
    };
    expect(await meta().listDays(delivery('c1'))).toEqual([
      {
        date: '2026-09-29',
        impressions: 9000,
        clicks: 61,
        spendVnd: 183_456,
        conversions: 2,
        conversionValueVnd: 1_250_000,
      },
      { date: '2026-09-30', impressions: 0, clicks: 0, spendVnd: 0, conversions: 0, conversionValueVnd: 0 },
    ]);
  });
});

describe('TikTok', () => {
  const tiktok = () =>
    new TiktokAdsPlatform({ accessToken: 'secret', advertiserId: '7', identityId: 'me', pixelId: undefined, baseUrl });
  const ok = (data: unknown) => ({ code: 0, message: 'OK', data });

  it('uploads the video and creates a disabled campaign', async () => {
    answers = {
      '/file/video/ad/upload/': ok([{ video_id: 'v1', video_cover_url: 'https://a.example/cover.jpg' }]),
      '/file/image/ad/upload/': ok({ image_id: 'i1' }),
      '/campaign/create/': ok({ campaign_id: 'c1' }),
      '/adgroup/create/': ok({ adgroup_id: 'g1' }),
      '/ad/create/': ok({ ad_ids: ['a1'] }),
      '/campaign/status/update/': ok({}),
      '/adgroup/budget/update/': ok({}),
    };
    const ids = await tiktok().createPaused(ad);
    expect(ids).toEqual({ externalId: 'c1', platformData: { adgroup_id: 'g1', ad_id: 'a1', video_id: 'v1' } });
    expect(requests[0]).toMatchObject({
      headers: { 'access-token': 'secret' },
      body: { advertiser_id: '7', upload_type: 'UPLOAD_BY_URL', video_url: ad.creative.mediaUrl },
    });
    expect(bodyOf('/campaign/create/')).toMatchObject({ operation_status: 'DISABLE', objective_type: 'TRAFFIC' });
    expect(bodyOf('/adgroup/create/')).toMatchObject({
      budget: 200_000,
      location_ids: ['1562822'],
      schedule_end_time: ad.endsAt.toISOString().slice(0, 19).replace('T', ' '),
      billing_event: 'CPC',
    });
    expect(bodyOf('/ad/create/')).toMatchObject({
      creatives: [{ video_id: 'v1', image_ids: ['i1'], ad_text: 'New kits are here', identity_id: 'me' }],
    });
    requests = [];
    await tiktok().activate(ids);
    await tiktok().pause(ids);
    await tiktok().setDailyBudget(ids, 300_000);
    expect(requests.map(({ body }) => body)).toMatchObject([
      { campaign_ids: ['c1'], operation_status: 'ENABLE' },
      { campaign_ids: ['c1'], operation_status: 'DISABLE' },
      { budget: [{ adgroup_id: 'g1', budget: 300_000 }] },
    ]);
  });

  it('takes a refusal that arrives as a success for what it is', async () => {
    answers = { '/status/update/': { code: 40_002, message: 'No permission', data: {} } };
    await expect(tiktok().pause({ externalId: 'c1', platformData: {} })).rejects.toMatchObject({
      message: 'TikTok: No permission',
      isRetryable: false,
    });
    answers = { '/status/update/': { code: 40_100, message: 'Too many requests', data: {} } };
    await expect(tiktok().pause({ externalId: 'c1', platformData: {} })).rejects.toMatchObject({ isRetryable: true });
  });

  it('reads the days', async () => {
    const metrics = {
      spend: '100000.4',
      impressions: '500',
      clicks: '20',
      complete_payment: '1',
      complete_payment_roas: '6',
    };
    answers = {
      '/report/integrated/get/': ok({ list: [{ dimensions: { stat_time_day: '2026-09-29 00:00:00' }, metrics }] }),
    };
    expect(await tiktok().listDays(delivery('c1'))).toEqual([
      {
        date: '2026-09-29',
        impressions: 500,
        clicks: 20,
        spendVnd: 100_000,
        conversions: 1,
        conversionValueVnd: 600_000,
      },
    ]);
    expect(requests[0]!.query).toMatchObject({ start_date: '2026-09-29', end_date: '2026-09-30', advertiser_id: '7' });
  });
});

describe('Google Ads', () => {
  const google = () =>
    new GoogleAdsPlatform({
      clientId: 'id',
      clientSecret: 'secret',
      developerToken: 'developer',
      refreshToken: 'refresh',
      customerId: '123',
      loginCustomerId: '456',
      baseUrl,
      tokenUrl: `${baseUrl}/token`,
    });
  const TOKEN = { '/token': { access_token: 'hour', expires_in: 3600 } };
  const campaign = 'customers/123/campaigns/77';
  const ids = { externalId: '77', platformData: { campaign, budget: 'customers/123/campaignBudgets/55' } };

  it('creates a paused search campaign with everything in one request', async () => {
    answers = {
      ...TOKEN,
      ':mutate': {
        mutateOperationResponses: [
          { campaignBudgetResult: { resourceName: 'customers/123/campaignBudgets/55' } },
          { campaignResult: { resourceName: campaign } },
          { adGroupResult: { resourceName: 'customers/123/adGroups/88' } },
        ],
      },
    };
    expect(await google().createPaused(ad)).toEqual({
      externalId: '77',
      platformData: { ...ids.platformData, ad_group: 'customers/123/adGroups/88' },
    });
    expect(sent()).toEqual(['POST /token', 'POST /customers/123/googleAds:mutate']);
    const { headers, body } = requests[1]!;
    expect(headers).toMatchObject({
      authorization: 'Bearer hour',
      'developer-token': 'developer',
      'login-customer-id': '456',
    });
    const operations = body.mutateOperations as Record<string, { create: Record<string, unknown> }>[];
    expect(operations.map((operation) => Object.keys(operation)[0])).toEqual([
      'campaignBudgetOperation',
      'campaignOperation',
      'campaignCriterionOperation',
      'adGroupOperation',
      'adGroupCriterionOperation',
      'adGroupCriterionOperation',
      'adGroupAdOperation',
    ]);
    expect(operations[0]!.campaignBudgetOperation!.create).toMatchObject({ amountMicros: '200000000000' });
    expect(operations[1]!.campaignOperation!.create).toMatchObject({
      status: 'PAUSED',
      advertisingChannelType: 'SEARCH',
      targetSpend: {},
      endDateTime: new Date(ad.endsAt.getTime() + 7 * 3_600_000).toISOString().slice(0, 19).replace('T', ' '),
    });
    expect(operations[2]!.campaignCriterionOperation!.create).toMatchObject({
      location: { geoTargetConstant: 'geoTargetConstants/2704' },
    });
  });

  it('starts, stops and changes a campaign in place, with one key for all of it', async () => {
    answers = { ...TOKEN, ':mutate': {} };
    const account = google();
    await account.activate(ids);
    await account.pause(ids);
    await account.setDailyBudget(ids, 300_000);
    expect(await account.setObjective(ids, { ...ad, objective: 'conversions' })).toBeNull();
    expect(requests.slice(1).map(({ path, body }) => [path, body])).toEqual([
      [
        '/customers/123/campaigns:mutate',
        { operations: [{ update: { resourceName: campaign, status: 'ENABLED' }, updateMask: 'status' }] },
      ],
      [
        '/customers/123/campaigns:mutate',
        { operations: [{ update: { resourceName: campaign, status: 'PAUSED' }, updateMask: 'status' }] },
      ],
      [
        '/customers/123/campaignBudgets:mutate',
        {
          operations: [
            {
              update: { resourceName: ids.platformData.budget, amountMicros: '300000000000' },
              updateMask: 'amountMicros',
            },
          ],
        },
      ],
      [
        '/customers/123/campaigns:mutate',
        {
          operations: [
            { update: { resourceName: campaign, maximizeConversions: {} }, updateMask: 'maximizeConversions' },
          ],
        },
      ],
    ]);
  });

  it('reads the days in dong, and says why it could not', async () => {
    const metrics = {
      impressions: '900',
      clicks: '30',
      costMicros: '123456700000',
      conversions: 1.4,
      conversionsValue: 600_000,
    };
    answers = { ...TOKEN, ':search': { results: [{ segments: { date: '2026-09-29' }, metrics }] } };
    expect(await google().listDays(delivery('77'))).toEqual([
      {
        date: '2026-09-29',
        impressions: 900,
        clicks: 30,
        spendVnd: 123_457,
        conversions: 1,
        conversionValueVnd: 600_000,
      },
    ]);
    answers = { ...TOKEN, ':search': {} };
    expect(await google().listDays(delivery('77'))).toEqual([]);
    answers = {
      ...TOKEN,
      ':search': { status: 429, body: { error: { message: 'Quota', status: 'RESOURCE_EXHAUSTED' } } },
    };
    await expect(google().listDays(delivery('77'))).rejects.toMatchObject({
      message: 'Google Ads: Quota',
      isRetryable: true,
    });
    await expect(google().listDays(delivery("77' OR 1=1"))).rejects.toBeInstanceOf(PlatformError);
  });
});

describe('a purchase', () => {
  const event = { event_id: '7' };

  it('reaches the pixel of Meta', async () => {
    await new MetaConversionAccount({ pixelId: 'px', token: 'secret', version: 'v24.0', baseUrl }).send(event);
    expect(sent()).toEqual(['POST /v24.0/px/events']);
    expect(requests[0]).toMatchObject({ headers: { authorization: 'Bearer secret' }, body: { data: [event] } });
  });

  it('reaches TikTok, whose refusal comes with status 200', async () => {
    const account = new TiktokConversionAccount({ pixelId: 'px', token: 'secret', baseUrl });
    answers = { '/track/': { code: 0 } };
    await account.send(event);
    expect(requests[0]).toMatchObject({
      ...{ path: '/event/track/', headers: { 'access-token': 'secret' } },
      body: { event_source: 'web', event_source_id: 'px', data: [event] },
    });
    answers = { '/track/': { code: 40_100, message: 'Slow down' } };
    await expect(account.send(event)).rejects.toMatchObject({ message: 'TikTok: Slow down', isRetryable: true });
  });

  it('reaches the conversion action of Google, whose refusal comes with status 200', async () => {
    const keys = { clientId: 'c', clientSecret: 's', developerToken: 'd', refreshToken: 'r', customerId: '12' };
    const account = new GoogleConversionAccount({
      ...{ ...keys, loginCustomerId: undefined, conversionActionId: '9', baseUrl, tokenUrl: `${baseUrl}/token` },
    });
    answers = { '/token': { access_token: 'fresh', expires_in: 3600 }, ':uploadClickConversions': {} };
    await account.send({ gclid: 'click' });
    expect(sent()).toEqual(['POST /token', 'POST /customers/12:uploadClickConversions']);
    expect(requests[1]!.body).toEqual({
      conversions: [{ gclid: 'click', conversionAction: 'customers/12/conversionActions/9' }],
      partialFailure: true,
    });
    answers[':uploadClickConversions'] = { partialFailureError: { message: 'Too old' } };
    await expect(account.send({ gclid: 'click' })).rejects.toMatchObject({
      ...{ message: 'Google Ads: Too old', isRetryable: false },
    });
  });
});

describe('the accounts of an environment', () => {
  const PAGE = { FACEBOOK_PAGE_ID: 'page', FACEBOOK_PAGE_ACCESS_TOKEN: 'secret', META_GRAPH_API_VERSION: 'v24.0' };
  const MODES = {
    FACEBOOK_PAGE_MODE: 'fake',
    META_ADS_MODE: 'fake',
    GOOGLE_ADS_MODE: 'fake',
    TIKTOK_ADS_MODE: 'fake',
    CONVERSIONS_MODE: 'fake',
  };
  const config = (env: object) => new ConfigService<Env, true>({ ...MODES, ...env });
  const modes = (env: object) => {
    const { meta, google, tiktok } = createAdPlatforms(config(env));
    return [createFacebookPage(config(env)).mode, meta.mode, google.mode, tiktok.mode];
  };

  it('are simulated outside of production, whatever keys there are', () => {
    expect(modes({ NODE_ENV: 'development', ...PAGE })).toEqual(['fake', 'fake', 'fake', 'fake']);
  });

  it('are never simulated in production: they are live with their keys and off without them', async () => {
    const env = { NODE_ENV: 'production', ...PAGE, FACEBOOK_PAGE_MODE: 'fake' };
    expect(modes(env)).toEqual(['live', 'off', 'off', 'off']);
    await expect(
      createAdPlatforms(config(env)).tiktok.activate({ externalId: 'c', platformData: {} }),
    ).rejects.toMatchObject({
      reason: 'PLATFORM_NOT_CONNECTED',
    });
  });

  it('report purchases where there is a pixel: simulated, and in production only with the key of the platform', () => {
    const accounts = (env: object) =>
      [...createConversionAccounts(config(env))].map(([platform, { mode }]) => `${platform} ${mode}`);
    const pixels = { META_PIXEL_ID: 'px', TIKTOK_PIXEL_ID: 'px', META_CAPI_TOKEN: 'secret' };
    expect(accounts({ NODE_ENV: 'development' })).toEqual([]);
    expect(accounts({ NODE_ENV: 'development', ...pixels })).toEqual(['meta fake', 'tiktok fake']);
    expect(accounts({ NODE_ENV: 'production', ...pixels })).toEqual(['meta live']);
  });

  it('stop the server when a live one has no keys', () => {
    expect(() => modes({ NODE_ENV: 'development', META_ADS_MODE: 'live' })).toThrow('META_ADS_MODE=live');
  });
});
