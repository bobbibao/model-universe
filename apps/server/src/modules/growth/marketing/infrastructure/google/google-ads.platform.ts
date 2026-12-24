import { z } from 'zod';
import type { IAdDay, IAdDelivery, IAdPlatform, IAdSpec } from '../../application/ports/ad-platform.interface.js';
import type { AdObjective } from '../../domain/ad-content.js';
import type { IPlatformIds } from '../../domain/ad.entity.js';
import { PlatformError } from '../../domain/platform.error.js';
import { JsonHttpClient } from '../json-http.client.js';

export interface IGoogleAdsOptions {
  readonly clientId: string;
  readonly clientSecret: string;
  readonly developerToken: string;
  readonly refreshToken: string;
  /** The ad account, digits only. */
  readonly customerId: string;
  /** The manager account, when the ad account belongs to one. */
  readonly loginCustomerId: string | undefined;
  /** Other servers, for tests. */
  readonly baseUrl?: string | undefined;
  readonly tokenUrl?: string | undefined;
}

const API_URL = 'https://googleads.googleapis.com/v25';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const VIETNAM = 'geoTargetConstants/2704';
const VIETNAM_OFFSET_MS = 7 * 3_600_000;
const MICROS = 1_000_000;
const MINUTE_MS = 60_000;

const tokenSchema = z.object({ access_token: z.string(), expires_in: z.number() });
const failureSchema = z.object({ error: z.object({ message: z.string(), status: z.string().optional() }) });
const resultSchema = z.object({ resourceName: z.string() }).optional();
const createdSchema = z.object({
  mutateOperationResponses: z.array(
    z.object({ campaignBudgetResult: resultSchema, campaignResult: resultSchema, adGroupResult: resultSchema }),
  ),
});
const metric = z.coerce.number().default(0);
const reportSchema = z.object({
  results: z
    .array(
      z
        .object({
          segments: z.object({ date: z.string() }),
          metrics: z.object({
            impressions: metric,
            clicks: metric,
            costMicros: metric,
            conversions: metric,
            conversionsValue: metric,
          }),
        })
        .transform(({ segments, metrics }): IAdDay => ({
          date: segments.date,
          impressions: metrics.impressions,
          clicks: metrics.clicks,
          spendVnd: Math.round(metrics.costMicros / MICROS),
          conversions: Math.round(metrics.conversions),
          conversionValueVnd: Math.round(metrics.conversionsValue),
        })),
    )
    .default([]),
});

const micros = (vnd: number): string => String(vnd * MICROS);
/** `yyyy-MM-dd HH:mm:ss` in Vietnam, the time zone of the account. */
const accountTime = (at: Date): string =>
  new Date(at.getTime() + VIETNAM_OFFSET_MS).toISOString().slice(0, 19).replace('T', ' ');
const biddingFor = (objective: AdObjective) =>
  objective === 'conversions' ? { maximizeConversions: {} } : { targetSpend: {} };

/** Search ads on Google. One request creates everything or nothing; amounts are millionths of a dong. */
export class GoogleAdsPlatform implements IAdPlatform {
  readonly mode = 'live';
  private readonly http: JsonHttpClient;
  private token: { readonly value: string; readonly expiresAt: number } | undefined;

  constructor(private readonly options: IGoogleAdsOptions) {
    const { developerToken, loginCustomerId } = options;
    this.http = new JsonHttpClient({
      platform: 'Google Ads',
      baseUrl: `${options.baseUrl ?? API_URL}/customers/${options.customerId}`,
      headers: async () => ({
        Authorization: `Bearer ${await this.accessToken()}`,
        'developer-token': developerToken,
        ...(loginCustomerId !== undefined && { 'login-customer-id': loginCustomerId }),
      }),
      explain: explainGoogleError,
    });
  }

  async createPaused(ad: IAdSpec): Promise<IPlatformIds> {
    const body = { mutateOperations: this.operationsFor(ad) };
    const answer = await this.http.send('/googleAds:mutate', { method: 'POST', body });
    const results = createdSchema.parse(answer).mutateOperationResponses;
    const nameOf = (result: 'campaignResult' | 'campaignBudgetResult' | 'adGroupResult') =>
      results.find((response) => response[result])?.[result]?.resourceName ?? '';
    const campaign = nameOf('campaignResult');
    return {
      externalId: campaign.split('/').at(-1) ?? '',
      platformData: { campaign, budget: nameOf('campaignBudgetResult'), ad_group: nameOf('adGroupResult') },
    };
  }

  activate(ids: IPlatformIds): Promise<void> {
    return this.updateCampaign(ids, { status: 'ENABLED' });
  }

  pause(ids: IPlatformIds): Promise<void> {
    return this.updateCampaign(ids, { status: 'PAUSED' });
  }

  setDailyBudget({ platformData }: IPlatformIds, dailyBudgetVnd: number): Promise<void> {
    return this.update('campaignBudgets', platformData.budget ?? '', { amountMicros: micros(dailyBudgetVnd) });
  }

  /** Google changes the bidding of a campaign in place. */
  async setObjective(ids: IPlatformIds, { objective }: IAdSpec): Promise<null> {
    await this.updateCampaign(ids, biddingFor(objective));
    return null;
  }

  async listDays({ ids, since, until }: IAdDelivery): Promise<IAdDay[]> {
    if (!/^\d+$/.test(ids.externalId))
      throw new PlatformError('Google Ads', 'the id of the campaign is not a number.', { isRefused: true });
    const query = `
      SELECT segments.date, metrics.impressions, metrics.clicks, metrics.cost_micros, metrics.conversions,
             metrics.conversions_value
        FROM campaign
       WHERE campaign.id = ${ids.externalId} AND segments.date BETWEEN '${since}' AND '${until}'`;
    return reportSchema.parse(await this.http.send('/googleAds:search', { method: 'POST', body: { query } })).results;
  }

  /** The negative numbers stand for what the same request creates. */
  private operationsFor(ad: IAdSpec): object[] {
    const { name, creative } = ad;
    const customer = `customers/${this.options.customerId}`;
    const budget = `${customer}/campaignBudgets/-1`;
    const campaign = `${customer}/campaigns/-2`;
    const adGroup = `${customer}/adGroups/-3`;
    // A start that has passed is refused; without one, the campaign starts when it is enabled.
    const isLater = ad.startsAt.getTime() > Date.now() + MINUTE_MS;
    return [
      {
        campaignBudgetOperation: {
          create: {
            resourceName: budget,
            name: `${ad.ref} budget`,
            deliveryMethod: 'STANDARD',
            amountMicros: micros(ad.dailyBudgetVnd),
            explicitlyShared: false,
          },
        },
      },
      {
        campaignOperation: {
          create: {
            resourceName: campaign,
            name,
            advertisingChannelType: 'SEARCH',
            status: 'PAUSED',
            campaignBudget: budget,
            ...biddingFor(ad.objective),
            networkSettings: { targetGoogleSearch: true, targetSearchNetwork: false, targetContentNetwork: false },
            containsEuPoliticalAdvertising: 'DOES_NOT_CONTAIN_EU_POLITICAL_ADVERTISING',
            ...(isLater && { startDateTime: accountTime(ad.startsAt) }),
            endDateTime: accountTime(ad.endsAt),
          },
        },
      },
      { campaignCriterionOperation: { create: { campaign, location: { geoTargetConstant: VIETNAM } } } },
      {
        adGroupOperation: {
          create: { resourceName: adGroup, name, campaign, type: 'SEARCH_STANDARD', status: 'ENABLED' },
        },
      },
      ...creative.keywords.map((text) => ({
        adGroupCriterionOperation: { create: { adGroup, status: 'ENABLED', keyword: { text, matchType: 'PHRASE' } } },
      })),
      {
        adGroupAdOperation: {
          create: {
            adGroup,
            status: 'ENABLED',
            ad: {
              finalUrls: [ad.landingUrl],
              responsiveSearchAd: {
                headlines: creative.headlines.map((text) => ({ text })),
                descriptions: creative.descriptions.map((text) => ({ text })),
              },
            },
          },
        },
      },
    ];
  }

  private updateCampaign({ externalId, platformData }: IPlatformIds, changes: object): Promise<void> {
    const name = platformData.campaign ?? `customers/${this.options.customerId}/campaigns/${externalId}`;
    return this.update('campaigns', name, changes);
  }

  private async update(service: 'campaigns' | 'campaignBudgets', resourceName: string, changes: object) {
    const operation = { update: { resourceName, ...changes }, updateMask: Object.keys(changes).join(',') };
    await this.http.send(`/${service}:mutate`, { method: 'POST', body: { operations: [operation] } });
  }

  /** The key for an hour that Google gives for our refresh token. */
  private async accessToken(): Promise<string> {
    if (this.token && this.token.expiresAt > Date.now()) return this.token.value;
    const { clientId, clientSecret, refreshToken, tokenUrl = TOKEN_URL } = this.options;
    const http = new JsonHttpClient({
      platform: 'Google Ads',
      baseUrl: tokenUrl,
      headers: () => Promise.resolve({}),
      explain: () => ({ message: 'signing in to the account failed.' }),
    });
    const granted = tokenSchema.parse(
      await http.send('', {
        method: 'POST',
        body: {
          grant_type: 'refresh_token',
          client_id: clientId,
          client_secret: clientSecret,
          refresh_token: refreshToken,
        },
      }),
    );
    this.token = { value: granted.access_token, expiresAt: Date.now() + granted.expires_in * 1000 - MINUTE_MS };
    return this.token.value;
  }
}

const RETRYABLE_STATUSES = new Set(['RESOURCE_EXHAUSTED', 'ABORTED', 'INTERNAL', 'UNAVAILABLE', 'DEADLINE_EXCEEDED']);

const explainGoogleError = (answer: unknown) => {
  const failure = failureSchema.safeParse(answer).data?.error;
  return { message: failure?.message, isTransient: RETRYABLE_STATUSES.has(failure?.status ?? '') };
};
