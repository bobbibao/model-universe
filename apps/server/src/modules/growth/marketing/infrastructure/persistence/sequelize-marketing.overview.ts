import { Injectable } from '@nestjs/common';
import { Op, QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import type { IPage, IPageRequest } from '#common/application/page.interface.js';
import type {
  ICampaignOverview,
  ICampaignPage,
  IDraftOverview,
  IGrowthFigures,
  IMarketingOverview,
} from '../../application/ports/marketing-overview.interface.js';
import { AdCampaignModel } from './ad-campaign.model.js';
import { MarketingCampaignModel } from './marketing-campaign.model.js';
import { MarketingDraftModel } from './marketing-draft.model.js';
import { MarketingPostModel } from './marketing-post.model.js';
import { toDraft } from './sequelize-draft.repository.js';

const IS_OF_AGENT = { agentActionId: { [Op.ne]: null } };

const slice = ({ page, perPage }: IPageRequest) => ({ limit: perPage, offset: (page - 1) * perPage });

const SPEND = `
  SELECT ad_ref AS ref, sum(spend_vnd)::float8 AS "spentVnd" FROM marketing.ad_metric_daily
   WHERE ad_ref IN (:refs) GROUP BY ad_ref`;
const COUPONS = `
  SELECT campaign_ref AS "campaignRef", code, discount_percent AS percent,
         is_active AND start_date <= :now AND expiration_date > :now AS "isUsable"
    FROM loyalty.coupon WHERE source = 'agent' AND campaign_ref IN (:refs) ORDER BY id`;
const DISCOUNTS = `
  SELECT campaign_ref AS "campaignRef", count(*)::integer AS count
    FROM pricing.product_discount
   WHERE campaign_ref IN (:refs) AND revoked_at IS NULL AND starts_at <= :now AND ends_at > :now
   GROUP BY campaign_ref`;

const FIGURES = `
  WITH today AS (SELECT (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS day),
       month AS (SELECT date_trunc('month', day)::date AS starts_on, day FROM today)
  SELECT to_char(starts_on, 'YYYY-MM') AS month,
         day - starts_on AS "daysDone",
         (starts_on + interval '1 month')::date - starts_on AS "daysInMonth",
         (SELECT coalesce(sum(revenue_vnd), 0)::float8 FROM analytics.sales_daily WHERE sales_daily.day >= starts_on)
           AS "revenueVnd",
         (SELECT revenue_target_vnd::float8 FROM analytics.growth_targets) AS "targetVnd",
         (SELECT coalesce(max(monthly_ad_cap_vnd), 0)::float8 FROM analytics.growth_targets) AS "adCapVnd",
         (SELECT coalesce(sum(total_vnd), 0)::float8 FROM analytics.orders_attributed
           WHERE campaign_ref LIKE 'ag-%' AND status <> 'CANCELLED'
             AND ordered_at >= starts_on::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh') AS "attributedRevenueVnd",
         (SELECT coalesce(sum(spent_vnd), 0)::float8 FROM marketing.marketing_budget_period
           WHERE period = to_char(starts_on, 'YYYY-MM')) AS "spendVnd",
         (SELECT coalesce(sum(incremental_profit_vnd), 0)::float8 FROM marketing.marketing_outcome
           WHERE measured_at >= starts_on::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh') AS "incrementalProfitVnd",
         (SELECT coalesce(jsonb_object_agg(verdict, count), '{}')
            FROM (SELECT verdict, count(*) FROM marketing.marketing_outcome
                   WHERE measured_at >= starts_on::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'
                   GROUP BY verdict) counted) AS outcomes,
         (SELECT coalesce(jsonb_agg(jsonb_build_object('platform', platform, 'spendVnd', spend,
                                                       'conversionValueVnd', value) ORDER BY platform), '[]')
            FROM (SELECT platform, sum(spend_vnd) AS spend, sum(conversion_value_vnd) AS value
                    FROM marketing.ad_metric_daily WHERE date >= starts_on GROUP BY platform) delivered) AS platforms
    FROM month`;

@Injectable()
export class SequelizeMarketingOverview implements IMarketingOverview {
  constructor(private readonly sequelize: Sequelize) {}

  async listDrafts(request: IPageRequest): Promise<IPage<IDraftOverview>> {
    const { rows, count: total } = await MarketingDraftModel.findAndCountAll({
      order: [['id', 'DESC']],
      ...slice(request),
    });
    return { ...request, items: await this.withResults(rows), total };
  }

  async findDraft(id: number): Promise<IDraftOverview | null> {
    const row = await MarketingDraftModel.findByPk(id);
    const [draft] = await this.withResults(row ? [row] : []);
    return draft ?? null;
  }

  async listAgentCampaigns(request: IPageRequest, now: Date): Promise<ICampaignPage> {
    const { rows, count: total } = await MarketingCampaignModel.findAndCountAll({
      where: IS_OF_AGENT,
      order: [['id', 'DESC']],
      ...slice(request),
    });
    const activeAds = await AdCampaignModel.count({ where: { ...IS_OF_AGENT, status: 'active' } });
    return { ...request, items: await this.toOverviews(rows, now), total, activeAds };
  }

  async readFigures(): Promise<IGrowthFigures> {
    const [figures] = await this.select<IGrowthFigures>(FIGURES, {});
    if (!figures) throw new Error('The figures of the month could not be read.');
    return figures;
  }

  private async withResults(rows: readonly MarketingDraftModel[]): Promise<IDraftOverview[]> {
    const refs = rows.map(({ ref }) => ref);
    const [campaigns, ads, posts] = await Promise.all([
      MarketingCampaignModel.findAll({ where: { ref: refs } }),
      AdCampaignModel.findAll({ where: { campaignRef: refs } }),
      MarketingPostModel.findAll({ where: { campaignRef: refs } }),
    ]);
    return rows.map((row) => {
      const ad = ads.find(({ campaignRef }) => campaignRef === row.ref);
      const post = posts.find(({ campaignRef }) => campaignRef === row.ref);
      return {
        ...toDraft(row),
        campaignStatus: campaigns.find(({ ref }) => ref === row.ref)?.status ?? null,
        adStatus: ad?.status ?? null,
        postStatus: post?.status ?? null,
        externalId: ad?.externalId ?? post?.externalId ?? null,
      };
    });
  }

  private async toOverviews(rows: readonly MarketingCampaignModel[], now: Date): Promise<ICampaignOverview[]> {
    if (!rows.length) return [];
    const refs = rows.map(({ ref }) => ref);
    const inOrder = { where: { campaignRef: refs }, order: [['id', 'ASC']] as [string, string][] };
    const ads = await AdCampaignModel.findAll(inOrder);
    const posts = await MarketingPostModel.findAll(inOrder);
    const spend = ads.length
      ? await this.select<{ ref: string; spentVnd: number }>(SPEND, { refs: ads.map(({ ref }) => ref) })
      : [];
    const spentVnd = new Map(spend.map((row) => [row.ref, row.spentVnd]));
    const coupons = await this.select<ICampaignOverview['coupons'][number] & { campaignRef: string }>(COUPONS, {
      refs,
      now,
    });
    const discounts = await this.select<{ campaignRef: string; count: number }>(DISCOUNTS, { refs, now });
    return rows.map((campaign) => {
      const isOfCampaign = ({ campaignRef }: { readonly campaignRef: string | null }) => campaignRef === campaign.ref;
      return {
        ref: campaign.ref,
        name: campaign.name,
        kind: campaign.kind,
        objective: campaign.objective,
        status: campaign.status,
        channels: campaign.channels,
        startsAt: campaign.startsAt,
        endsAt: campaign.endsAt,
        budgetVnd: campaign.budgetVnd,
        threadId: campaign.threadId,
        ads: ads.filter(isOfCampaign).map((ad) => ({
          ref: ad.ref,
          platform: ad.platform,
          status: ad.status,
          objective: ad.objective,
          dailyBudgetVnd: ad.dailyBudgetVnd,
          totalBudgetVnd: ad.totalBudgetVnd,
          spentVnd: spentVnd.get(ad.ref) ?? 0,
          endsAt: ad.endsAt,
        })),
        posts: posts.filter(isOfCampaign).map(({ ref, status, publishedAt, scheduledAt, link }) => ({
          ref,
          status,
          at: publishedAt ?? scheduledAt,
          link,
        })),
        coupons: coupons.filter(isOfCampaign).map(({ code, percent, isUsable }) => ({ code, percent, isUsable })),
        activeDiscounts: discounts.find(isOfCampaign)?.count ?? 0,
      };
    });
  }

  private select<T extends object>(sql: string, replacements: Readonly<Record<string, unknown>>): Promise<T[]> {
    return this.sequelize.query<T>(sql, { replacements, type: QueryTypes.SELECT });
  }
}
