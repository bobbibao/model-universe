import { Injectable } from '@nestjs/common';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { ProductsFacade } from '../../../catalog/products/index.js';
import type { RecommendationReportDto } from '../dto/recommendation.dto.js';
import {
  RECOMMENDATION_STRATEGIES,
  RECOMMENDATION_SURFACES,
  type RecommendationEventModel,
} from '../models/recommendation-event.model.js';

const TOP = 10;

interface IGroup extends Pick<RecommendationEventModel, 'eventType' | 'productId' | 'strategy' | 'surface'> {
  readonly count: number;
}
interface ICounts {
  readonly impressions: number;
  readonly clicks: number;
  readonly addToCarts: number;
  readonly ctrPercent: number;
}

const percent = (part: number, whole: number): number => Number(((part / Math.max(1, whole)) * 100).toFixed(2));
const sum = (groups: readonly IGroup[], eventType: string): number =>
  groups.filter((group) => group.eventType === eventType).reduce((total, { count }) => total + count, 0);
const countsOf = (groups: readonly IGroup[]): ICounts => {
  const impressions = sum(groups, 'rec_impression');
  const clicks = sum(groups, 'rec_click');
  return { impressions, clicks, addToCarts: sum(groups, 'rec_add_to_cart'), ctrPercent: percent(clicks, impressions) };
};
/** Of the clicks, or of the impressions while nobody clicked. */
const addToCartPercent = ({ impressions, clicks, addToCarts }: ICounts) => percent(addToCarts, clicks || impressions);

/** How the recommendations do, for the admin. */
@Injectable()
export class RecommendationReportService {
  constructor(
    private readonly sequelize: Sequelize,
    private readonly products: ProductsFacade,
  ) {}

  async read(days: number): Promise<RecommendationReportDto> {
    const since = `created_at >= now() - :days * interval '1 day'`;
    const select = <T extends object>(sql: string) =>
      this.sequelize.query<T>(sql, { replacements: { days, top: TOP }, type: QueryTypes.SELECT });
    const [groups, [sessions], topSearches] = await Promise.all([
      select<IGroup>(
        `SELECT event_type AS "eventType", product_id AS "productId", strategy, surface, count(*)::int AS count
           FROM engagement.recommendation_event WHERE ${since} GROUP BY 1, 2, 3, 4`,
      ),
      select<{ readonly count: number }>(
        `SELECT count(DISTINCT session_key)::int AS count FROM engagement.recommendation_event WHERE ${since}`,
      ),
      select<{ readonly query: string; readonly count: number }>(
        `SELECT lower(btrim(search_query)) AS query, count(*)::int AS count FROM engagement.recommendation_event
          WHERE ${since} AND event_type = 'search' AND btrim(search_query) <> ''
          GROUP BY 1 ORDER BY 2 DESC, 1 LIMIT :top`,
      ),
    ]);
    const totals = countsOf(groups);
    const all = groups.reduce((total, { count }) => total + count, 0);
    const behaviorSignals = all - totals.impressions - totals.clicks - totals.addToCarts;
    return {
      days,
      totals: {
        ...totals,
        addToCartPercent: addToCartPercent(totals),
        behaviorSignals,
        sessions: sessions?.count ?? 0,
      },
      byStrategy: RECOMMENDATION_STRATEGIES.map((strategy) => {
        const counts = countsOf(groups.filter((group) => group.strategy === strategy));
        return { strategy, ...counts, addToCartPercent: addToCartPercent(counts) };
      }),
      bySurface: RECOMMENDATION_SURFACES.map((surface) => ({
        surface,
        ...countsOf(groups.filter((group) => group.surface === surface)),
      })),
      topProducts: await this.topProducts(groups),
      topSearches,
    };
  }

  private async topProducts(groups: readonly IGroup[]): Promise<RecommendationReportDto['topProducts']> {
    const ofProduct = new Map<number, IGroup[]>();
    for (const group of groups)
      if (group.productId !== null && group.eventType.startsWith('rec_'))
        ofProduct.set(group.productId, [...(ofProduct.get(group.productId) ?? []), group]);
    const top = [...ofProduct]
      .map(([productId, own]) => ({ productId, ...countsOf(own) }))
      .toSorted((a, b) => pointsOf(b) - pointsOf(a) || a.productId - b.productId)
      .slice(0, TOP);
    const items = await this.products.findSaleItems(top.map(({ productId }) => productId));
    return top.flatMap((counts) => {
      const item = items.get(counts.productId);
      if (!item) return [];
      const { name, slug, brandName, scale, listPriceVnd, stock } = item;
      return { ...counts, name, slug, brandName, scale, listPriceVnd, stock };
    });
  }
}

const pointsOf = ({ impressions, clicks, addToCarts }: ICounts): number => addToCarts * 5 + clicks * 2 + impressions;
