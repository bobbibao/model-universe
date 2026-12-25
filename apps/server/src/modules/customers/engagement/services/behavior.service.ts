import { Injectable } from '@nestjs/common';
import { Op, QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { CategoriesService } from '../../../catalog/categories/index.js';
import { ProductsFacade } from '../../../catalog/products/index.js';
import type { RecordRecommendationEventDto } from '../dto/recommendation.dto.js';
import { RecommendationEventModel } from '../models/recommendation-event.model.js';

/** The same view or impression again within this time is one. */
const REPEATED_WITHIN_MS = 5000;
const OWN_EVENTS = 120;
const TREND_DAYS = 14;

interface IListingPoints {
  readonly listingId: number;
  readonly points: number;
}
const byListing = (rows: readonly IListingPoints[]): ReadonlyMap<number, number> =>
  new Map(rows.map(({ listingId, points }) => [listingId, points]));

/** What people do in the shop, with or without an account. */
@Injectable()
export class BehaviorService {
  constructor(
    private readonly sequelize: Sequelize,
    private readonly products: ProductsFacade,
    private readonly categories: CategoriesService,
  ) {}

  async record(event: RecordRecommendationEventDto, userId: number | null): Promise<void> {
    const { eventType, sessionKey, categorySlug, dwellMs = null, strategy = null, surface = null } = event;
    const { productId, sourceProductId } = event;
    const ids = [productId, sourceProductId].filter((id) => typeof id === 'number');
    const listings = await this.products.findListings(ids);
    const product = productId ? listings.get(productId) : undefined;
    // A product that does not exist says nothing about anybody.
    if (productId && !product) return;

    const about = {
      userId,
      sessionKey,
      eventType,
      productId: product?.id ?? null,
      sourceProductId: listings.get(sourceProductId ?? 0)?.id ?? null,
      searchQuery: event.searchQuery === '' ? null : (event.searchQuery ?? null),
      strategy,
      surface,
    };
    if ((eventType === 'rec_impression' || eventType === 'product_view') && (await this.isRepeated(about))) return;
    const categoryId = product?.categoryId ?? (categorySlug ? await this.categoryIdOf(categorySlug) : null);
    await RecommendationEventModel.create({ ...about, categoryId, dwellMs, priceVnd: product?.listPriceVnd ?? null });
  }

  /** What this account looked at, the latest first, each product once. */
  async listViewedNames(userId: number, limit: number): Promise<string[]> {
    const events = await this.listOwn(null, userId);
    const ids = events.flatMap(({ eventType, productId }) => (eventType === 'product_view' ? (productId ?? []) : []));
    const listings = await this.products.findListings(ids);
    return [...new Set(ids.flatMap((id) => listings.get(id)?.name ?? []))].slice(0, limit);
  }

  /** The latest of this browser and this account. */
  listOwn(sessionKey: string | null, userId: number | null): Promise<RecommendationEventModel[]> {
    const own = [...(sessionKey === null ? [] : [{ sessionKey }]), ...(userId === null ? [] : [{ userId }])];
    if (!own.length) return Promise.resolve([]);
    return RecommendationEventModel.findAll({
      where: { [Op.or]: own },
      order: [
        ['createdAt', 'DESC'],
        ['id', 'DESC'],
      ],
      limit: OWN_EVENTS,
    });
  }

  /** What people who looked at these listings looked at too, or went to from there. */
  async countViewedWith(listingIds: readonly number[]): Promise<ReadonlyMap<number, number>> {
    if (!listingIds.length) return new Map();
    const rows = await this.sequelize.query<IListingPoints>(
      `WITH next_step AS (
         SELECT product_id, CASE event_type WHEN 'rec_add_to_cart' THEN 3 WHEN 'rec_click' THEN 2 ELSE 1 END AS points
           FROM engagement.recommendation_event
          WHERE source_product_id IN (:listingIds) AND event_type IN ('rec_click', 'rec_add_to_cart', 'product_view')
          ORDER BY created_at DESC LIMIT 500
       ), viewer AS (
         SELECT DISTINCT session_key FROM (
           SELECT session_key FROM engagement.recommendation_event
            WHERE product_id IN (:listingIds) AND event_type IN ('product_view', 'add_to_cart', 'wishlist_add')
            ORDER BY created_at DESC LIMIT 120) latest
       ), same_session AS (
         SELECT product_id, CASE WHEN event_type IN ('add_to_cart', 'rec_add_to_cart') THEN 2 ELSE 1 END AS points
           FROM engagement.recommendation_event
          WHERE session_key IN (SELECT session_key FROM viewer)
            AND event_type IN ('product_view', 'add_to_cart', 'rec_add_to_cart', 'wishlist_add')
          ORDER BY created_at DESC LIMIT 800
       )
       SELECT product_id AS "listingId", sum(points)::int AS points
         FROM (SELECT * FROM next_step UNION ALL SELECT * FROM same_session) seen
        WHERE product_id IS NOT NULL AND product_id NOT IN (:listingIds)
        GROUP BY product_id`,
      { replacements: { listingIds: [...listingIds] }, type: QueryTypes.SELECT },
    );
    return byListing(rows);
  }

  /** 0 to 1 by listing: what customers did with it in two weeks, against the busiest one. */
  async trends(): Promise<ReadonlyMap<number, number>> {
    const rows = await this.sequelize.query<IListingPoints>(
      `SELECT "listingId", (points / max(points) OVER ())::float8 AS points FROM (
         SELECT product_id AS "listingId", sum(CASE event_type WHEN 'add_to_cart' THEN 3 WHEN 'rec_add_to_cart' THEN 3
                  WHEN 'wishlist_add' THEN 2.2 WHEN 'rec_click' THEN 1.8 ELSE 1 END) AS points
           FROM engagement.recommendation_event
          WHERE product_id IS NOT NULL AND created_at >= now() - :days * interval '1 day'
            AND event_type IN ('product_view', 'rec_click', 'add_to_cart', 'rec_add_to_cart', 'wishlist_add')
          GROUP BY product_id) busy`,
      { replacements: { days: TREND_DAYS }, type: QueryTypes.SELECT },
    );
    return byListing(rows);
  }

  private async isRepeated(about: Readonly<Record<string, number | string | null>>): Promise<boolean> {
    const since = new Date(Date.now() - REPEATED_WITHIN_MS);
    return (await RecommendationEventModel.count({ where: { ...about, createdAt: { [Op.gte]: since } } })) > 0;
  }

  private async categoryIdOf(slug: string): Promise<number | null> {
    const categories = await this.categories.byId();
    return [...categories.values()].find((category) => category.slug === slug)?.id ?? null;
  }
}
