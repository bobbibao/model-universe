import { z } from 'zod';
import type { IAdDay, IAdDelivery, IAdPlatform, IAdSpec } from '../../application/ads/ports/ad-platform.interface.js';
import type { AdObjective } from '../../domain/ads/ad-content.js';
import type { IPlatformIds } from '../../domain/ads/ad.entity.js';
import { PlatformError } from '../../domain/shared/platform.error.js';
import { explainGraphError, GRAPH_URL } from '../facebook/graph-error.js';
import { JsonHttpClient } from '../json-http.client.js';

export interface IMetaAdsOptions {
  readonly accessToken: string;
  readonly adAccountId: string;
  readonly pageId: string;
  /** Only ads for conversions need it. */
  readonly pixelId: string | undefined;
  readonly version: string;
  /** Another server, for tests. */
  readonly baseUrl?: string | undefined;
}

const PURCHASES = ['purchase', 'offsite_conversion.fb_pixel_purchase'];

const createdSchema = z.object({ id: z.string() });
const wholeNumber = z.coerce.number().default(0).transform(Math.round);
const purchases = z
  .array(z.object({ action_type: z.string(), value: z.coerce.number() }))
  .default([])
  .transform((actions) => Math.round(actions.find(({ action_type: type }) => PURCHASES.includes(type))?.value ?? 0));
const insightsSchema = z.object({
  data: z.array(
    z
      .object({
        date_start: z.string(),
        spend: wholeNumber,
        impressions: wholeNumber,
        clicks: wholeNumber,
        actions: purchases,
        action_values: purchases,
      })
      .transform((day): IAdDay => ({
        date: day.date_start,
        impressions: day.impressions,
        clicks: day.clicks,
        spendVnd: day.spend,
        conversions: day.actions,
        conversionValueVnd: day.action_values,
      })),
  ),
});

/**
 * Ads on Facebook and Instagram: a campaign, an ad set (budget, Vietnam, dates), a creative and an ad. All but the
 * campaign are active from the start, so the campaign alone starts and stops it. Meta takes VND as whole amounts.
 */
export class MetaAdsPlatform implements IAdPlatform {
  readonly mode = 'live';
  private readonly http: JsonHttpClient;

  constructor(private readonly options: IMetaAdsOptions) {
    this.http = new JsonHttpClient({
      platform: 'Meta',
      baseUrl: `${options.baseUrl ?? GRAPH_URL}/${options.version}`,
      headers: () => Promise.resolve({ Authorization: `Bearer ${options.accessToken}` }),
      explain: explainGraphError,
    });
  }

  async createPaused(ad: IAdSpec): Promise<IPlatformIds> {
    const { name, landingUrl: link, creative } = ad;
    // Before the first call, so that a refusal leaves nothing behind.
    const optimization = this.optimizationFor(ad.objective);
    const campaignId = await this.create('campaigns', {
      name,
      objective: ad.objective === 'conversions' ? 'OUTCOME_SALES' : 'OUTCOME_TRAFFIC',
      status: 'PAUSED',
      special_ad_categories: [],
    });
    const adSetId = await this.create('adsets', {
      name,
      campaign_id: campaignId,
      daily_budget: ad.dailyBudgetVnd,
      billing_event: 'IMPRESSIONS',
      bid_strategy: 'LOWEST_COST_WITHOUT_CAP',
      targeting: { geo_locations: { countries: ['VN'] } },
      start_time: ad.startsAt.toISOString(),
      end_time: ad.endsAt.toISOString(),
      status: 'ACTIVE',
      ...optimization,
    });
    const creativeId = await this.create('adcreatives', {
      name,
      object_story_spec: {
        page_id: this.options.pageId,
        link_data: {
          link,
          message: creative.primaryText ?? '',
          name: creative.headline ?? '',
          ...(creative.mediaUrl !== null && { picture: creative.mediaUrl }),
          call_to_action: { type: 'SHOP_NOW', value: { link } },
        },
      },
    });
    const adId = await this.create('ads', {
      name,
      adset_id: adSetId,
      creative: { creative_id: creativeId },
      status: 'ACTIVE',
    });
    return { externalId: campaignId, platformData: { adset_id: adSetId, creative_id: creativeId, ad_id: adId } };
  }

  activate({ externalId }: IPlatformIds): Promise<void> {
    return this.update(externalId, { status: 'ACTIVE' });
  }

  pause({ externalId }: IPlatformIds): Promise<void> {
    return this.update(externalId, { status: 'PAUSED' });
  }

  setDailyBudget({ platformData }: IPlatformIds, dailyBudgetVnd: number): Promise<void> {
    return this.update(platformData.adset_id ?? '', { daily_budget: dailyBudgetVnd });
  }

  async setObjective(ids: IPlatformIds, ad: IAdSpec): Promise<IPlatformIds> {
    await this.pause(ids);
    return this.createPaused(ad);
  }

  async listDays({ ids, since, until }: IAdDelivery): Promise<IAdDay[]> {
    const answer = await this.http.send(`/${ids.externalId}/insights`, {
      query: {
        fields: 'spend,impressions,clicks,actions,action_values',
        time_range: JSON.stringify({ since, until }),
        time_increment: '1',
        limit: '100',
      },
    });
    return insightsSchema.parse(answer).data;
  }

  private optimizationFor(objective: AdObjective): object {
    if (objective === 'traffic') return { optimization_goal: 'LINK_CLICKS' };
    const { pixelId } = this.options;
    if (pixelId === undefined)
      throw new PlatformError('Meta', 'an ad for conversions needs META_PIXEL_ID.', { isRefused: true });
    return {
      optimization_goal: 'OFFSITE_CONVERSIONS',
      promoted_object: { pixel_id: pixelId, custom_event_type: 'PURCHASE' },
    };
  }

  private async create(edge: string, body: object): Promise<string> {
    const path = `/act_${this.options.adAccountId}/${edge}`;
    return createdSchema.parse(await this.http.send(path, { method: 'POST', body })).id;
  }

  private async update(id: string, body: object): Promise<void> {
    await this.http.send(`/${id}`, { method: 'POST', body });
  }
}
