import { z } from 'zod';
import type { IAdDay, IAdDelivery, IAdPlatform, IAdSpec } from '../../application/ports/ad-platform.interface.js';
import type { AdObjective } from '../../domain/ad-content.js';
import type { IPlatformIds } from '../../domain/ad.entity.js';
import { PlatformError } from '../../domain/platform.error.js';
import { JsonHttpClient } from '../json-http.client.js';

export interface ITiktokAdsOptions {
  readonly accessToken: string;
  readonly advertiserId: string;
  /** The name and picture shown on the ads. */
  readonly identityId: string;
  /** Only ads for conversions need it. */
  readonly pixelId: string | undefined;
  /** Another server, for tests. */
  readonly baseUrl?: string | undefined;
}

const API_URL = 'https://business-api.tiktok.com/open_api/v1.3';
const VIETNAM = '1562822';
/** Too many requests, and errors of the system. */
const RETRYABLE_CODES = new Set([40_100, 50_000, 50_002]);

/** TikTok answers 200 for everything; `code` 0 is success. */
const answerSchema = z.object({ code: z.number(), message: z.string().default(''), data: z.unknown() });
const campaignSchema = z.object({ campaign_id: z.string() });
const adGroupSchema = z.object({ adgroup_id: z.string() });
const adsSchema = z.object({ ad_ids: z.array(z.string()).min(1) });
const videosSchema = z.array(z.object({ video_id: z.string(), video_cover_url: z.string() })).min(1);
const imageSchema = z.object({ image_id: z.string() });
const metric = z.coerce.number().default(0);
const reportSchema = z.object({
  list: z.array(
    z
      .object({
        dimensions: z.object({ stat_time_day: z.string() }),
        metrics: z.object({
          spend: metric,
          impressions: metric,
          clicks: metric,
          complete_payment: metric,
          complete_payment_roas: metric,
        }),
      })
      .transform(({ dimensions, metrics }): IAdDay => {
        const spendVnd = Math.round(metrics.spend);
        return {
          date: dimensions.stat_time_day.slice(0, 'YYYY-MM-DD'.length),
          impressions: metrics.impressions,
          clicks: metrics.clicks,
          spendVnd,
          conversions: Math.round(metrics.complete_payment),
          conversionValueVnd: Math.round(spendVnd * metrics.complete_payment_roas),
        };
      }),
  ),
});

/** `YYYY-MM-DD HH:MM:SS` in UTC, as the API wants its times. */
const utc = (at: Date): string => at.toISOString().slice(0, 19).replace('T', ' ');

/** Video ads on TikTok: a disabled campaign, an ad group (budget, Vietnam, dates) and one ad. */
export class TiktokAdsPlatform implements IAdPlatform {
  readonly mode = 'live';
  private readonly http: JsonHttpClient;

  constructor(private readonly options: ITiktokAdsOptions) {
    this.http = new JsonHttpClient({
      platform: 'TikTok',
      baseUrl: options.baseUrl ?? API_URL,
      headers: () => Promise.resolve({ 'Access-Token': options.accessToken }),
      explain: (answer) => ({ message: answerSchema.safeParse(answer).data?.message }),
    });
  }

  async createPaused(ad: IAdSpec): Promise<IPlatformIds> {
    const { ref, name, creative } = ad;
    // Before the first call, so that a refusal leaves nothing behind.
    const optimization = this.optimizationFor(ad.objective);
    const { videoId, imageId } = await this.uploadVideo(ref, creative.mediaUrl);
    const { campaign_id: campaignId } = await this.post('/campaign/create/', campaignSchema, {
      campaign_name: name,
      objective_type: ad.objective === 'conversions' ? 'WEB_CONVERSIONS' : 'TRAFFIC',
      budget_mode: 'BUDGET_MODE_INFINITE',
      operation_status: 'DISABLE',
    });
    const { adgroup_id: adGroupId } = await this.post('/adgroup/create/', adGroupSchema, {
      campaign_id: campaignId,
      adgroup_name: name,
      promotion_type: 'WEBSITE',
      placement_type: 'PLACEMENT_TYPE_AUTOMATIC',
      location_ids: [VIETNAM],
      budget_mode: 'BUDGET_MODE_DAY',
      budget: ad.dailyBudgetVnd,
      schedule_type: 'SCHEDULE_START_END',
      schedule_start_time: utc(new Date(Math.max(ad.startsAt.getTime(), Date.now()))),
      schedule_end_time: utc(ad.endsAt),
      bid_type: 'BID_TYPE_NO_BID',
      pacing: 'PACING_MODE_SMOOTH',
      ...optimization,
    });
    const { ad_ids: adIds } = await this.post('/ad/create/', adsSchema, {
      adgroup_id: adGroupId,
      creatives: [
        {
          ad_name: name,
          ad_format: 'SINGLE_VIDEO',
          identity_type: 'CUSTOMIZED_USER',
          identity_id: this.options.identityId,
          video_id: videoId,
          image_ids: [imageId],
          ad_text: creative.adText ?? '',
          call_to_action: 'SHOP_NOW',
          landing_page_url: ad.landingUrl,
        },
      ],
    });
    return {
      externalId: campaignId,
      platformData: { adgroup_id: adGroupId, ad_id: adIds[0] ?? '', video_id: videoId },
    };
  }

  activate(ids: IPlatformIds): Promise<void> {
    return this.setStatus(ids, 'ENABLE');
  }

  pause(ids: IPlatformIds): Promise<void> {
    return this.setStatus(ids, 'DISABLE');
  }

  async setDailyBudget({ platformData }: IPlatformIds, dailyBudgetVnd: number): Promise<void> {
    await this.post('/adgroup/budget/update/', z.unknown(), {
      budget: [{ adgroup_id: platformData.adgroup_id, budget: dailyBudgetVnd }],
    });
  }

  async setObjective(ids: IPlatformIds, ad: IAdSpec): Promise<IPlatformIds> {
    await this.pause(ids);
    return this.createPaused(ad);
  }

  async listDays({ ids, since, until }: IAdDelivery): Promise<IAdDay[]> {
    const answer = await this.http.send('/report/integrated/get/', {
      query: {
        advertiser_id: this.options.advertiserId,
        report_type: 'BASIC',
        data_level: 'AUCTION_CAMPAIGN',
        dimensions: JSON.stringify(['campaign_id', 'stat_time_day']),
        metrics: JSON.stringify(['spend', 'impressions', 'clicks', 'complete_payment', 'complete_payment_roas']),
        start_date: since,
        end_date: until,
        filtering: JSON.stringify([
          { field_name: 'campaign_ids', filter_type: 'IN', filter_value: JSON.stringify([ids.externalId]) },
        ]),
        page_size: '1000',
      },
    });
    return this.unwrap(answer, reportSchema).list;
  }

  private optimizationFor(objective: AdObjective): object {
    if (objective === 'traffic') return { optimization_goal: 'CLICK', billing_event: 'CPC' };
    const { pixelId } = this.options;
    if (pixelId === undefined)
      throw new PlatformError('TikTok', 'an ad for conversions needs TIKTOK_PIXEL_ID.', { isRefused: true });
    return {
      optimization_goal: 'CONVERT',
      optimization_event: 'COMPLETE_PAYMENT',
      pixel_id: pixelId,
      billing_event: 'OCPM',
    };
  }

  /** TikTok fetches the video itself; the first picture of it becomes the cover of the ad. */
  private async uploadVideo(ref: string, url: string | null) {
    if (url === null) throw new PlatformError('TikTok', 'the ad needs a video.', { isRefused: true });
    const [video] = await this.post('/file/video/ad/upload/', videosSchema, {
      upload_type: 'UPLOAD_BY_URL',
      video_url: url,
      file_name: `${ref}.mp4`,
    });
    const cover = await this.post('/file/image/ad/upload/', imageSchema, {
      upload_type: 'UPLOAD_BY_URL',
      image_url: video?.video_cover_url,
      file_name: `${ref}-cover.jpg`,
    });
    return { videoId: video?.video_id ?? '', imageId: cover.image_id };
  }

  private async setStatus({ externalId }: IPlatformIds, status: 'ENABLE' | 'DISABLE'): Promise<void> {
    await this.post('/campaign/status/update/', z.unknown(), {
      campaign_ids: [externalId],
      operation_status: status,
    });
  }

  private async post<TSchema extends z.ZodType>(
    path: string,
    schema: TSchema,
    body: object,
  ): Promise<z.output<TSchema>> {
    const { advertiserId } = this.options;
    const answer = await this.http.send(path, { method: 'POST', body: { advertiser_id: advertiserId, ...body } });
    return this.unwrap(answer, schema);
  }

  private unwrap<TSchema extends z.ZodType>(answer: unknown, schema: TSchema): z.output<TSchema> {
    const { code, message, data } = answerSchema.parse(answer);
    if (code !== 0) {
      const isRetryable = RETRYABLE_CODES.has(code);
      throw new PlatformError('TikTok', message, { isRefused: true, isRetryable });
    }
    return schema.parse(data);
  }
}
