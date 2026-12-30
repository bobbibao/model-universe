import { Injectable } from '@nestjs/common';
import type { IPeriod } from '#common/domain/period.js';
import { periodBefore } from './business-report.js';
import { LINE_COST, STOCK_VALUE } from './cost-of-goods.sql.js';
import { bandOf, count, inPeriod, LINE_NET, LIVE, PLACED, SOLD_LINES, sumVnd } from './placed-orders.sql.js';
import { SnapshotReader } from './snapshot.reader.js';
import { bandsOf, type IBandRow } from './statistics.js';
import type { ProductStatisticsDto } from '../dto/statistics.dto.js';

export type RankedProduct = ProductStatisticsDto['bestSellers'][number];
type Slice = ProductStatisticsDto['categories'][number];

const PRICES = [500_000, 1_000_000, 2_000_000, 3_000_000, 5_000_000];
const AGE_DAYS = [30, 60, 90, 180];
const SLOW_DAYS = 60;
const MAX_BRANDS = 8;

/** The cost of a partner's goods is not ours to know. */
const OWN_VALUE = `CASE WHEN product.partner_id IS NULL THEN ${STOCK_VALUE} ELSE 0 END`;
const LISTED = 'NOT product.is_archived AND product.catalog_canonical_id IS NULL';
const SOLD_PRODUCTS = `${SOLD_LINES} LEFT JOIN products.product product ON product.id = line.product_id`;
const COSTED_PRODUCTS = `${SOLD_PRODUCTS} CROSS JOIN LATERAL (SELECT ${LINE_COST} AS vnd) cost`;
const CATEGORY = 'LEFT JOIN categories.category category ON category.id = product.category_id';

const ACTIVITY = `
  WITH sold AS (
    SELECT line.product_id, sum(line.quantity)::integer AS units, ${sumVnd(LINE_NET)} AS net,
           CASE WHEN bool_and(cost.vnd IS NOT NULL) THEN ${sumVnd('cost.vnd')} END AS cost
      FROM ${COSTED_PRODUCTS} WHERE ${PLACED} GROUP BY line.product_id),
  interest AS (
    SELECT product_id, ${count(`event_type = 'product_view'`)} AS views, ${count(`event_type = 'add_to_cart'`)} AS carts,
           ${count(`event_type = 'wishlist_add'`)} AS wishes
      FROM engagement.recommendation_event
     WHERE product_id IS NOT NULL AND ${inPeriod('created_at')} GROUP BY product_id)
  SELECT product.id AS "productId", product.name, product.image_url AS "imageUrl", product.stock,
         product.is_archived AS "isArchived", product.catalog_canonical_id IS NOT NULL AS "isDuplicate",
         coalesce(sold.units, 0) AS units, coalesce(sold.net, 0) AS "netSalesVnd",
         coalesce(interest.views, 0) AS views, coalesce(interest.carts, 0) AS "cartAdds",
         coalesce(interest.wishes, 0) AS wishes,
         CASE WHEN sold.units IS NULL THEN 0 ELSE sold.cost END AS "costVnd",
         (SELECT coalesce(sum(line.quantity), 0)::integer FROM ${SOLD_LINES}
           WHERE line.product_id = product.id AND ${LIVE}
             AND sale.created_at >= now() - interval '90 days') AS "soldIn90Days"
    FROM products.product product
    LEFT JOIN sold ON sold.product_id = product.id
    LEFT JOIN interest ON interest.product_id = product.id
   WHERE sold.units > 0 OR interest.views + interest.carts + interest.wishes > 0
   ORDER BY product.id`;

const soldBy = (label: string, limit = 'ALL'): string => `
  SELECT ${label} AS label, sum(line.quantity)::integer AS count, ${sumVnd(LINE_NET)} AS "amountVnd"
    FROM ${SOLD_PRODUCTS} ${CATEGORY} WHERE ${PLACED}
   GROUP BY 1 ORDER BY "amountVnd" DESC, label LIMIT ${limit}`;
const PRICE_BANDS = `
  SELECT ${bandOf('line.unit_price_vnd', PRICES)} AS band, sum(line.quantity)::integer AS count,
         ${sumVnd(LINE_NET)} AS "amountVnd"
    FROM ${SOLD_LINES} WHERE ${PLACED} GROUP BY band`;
const PROFIT = `
  SELECT ${sumVnd(LINE_NET, 'cost.vnd IS NOT NULL')} AS "netSalesVnd", ${sumVnd('cost.vnd')} AS "costVnd",
         coalesce(sum(line.quantity) FILTER (WHERE cost.vnd IS NOT NULL), 0)::integer AS "coveredUnits",
         coalesce(sum(line.quantity), 0)::integer AS units
    FROM ${COSTED_PRODUCTS} WHERE ${PLACED}`;
const CATEGORY_PROFITS = `
  SELECT coalesce(category.name, '') AS label, sum(line.quantity)::integer AS count,
         ${sumVnd(`${LINE_NET} - cost.vnd`)} AS "amountVnd"
    FROM ${COSTED_PRODUCTS} ${CATEGORY} WHERE ${PLACED} AND cost.vnd IS NOT NULL
   GROUP BY 1 ORDER BY "amountVnd" DESC, label`;
const RECOMMENDATIONS = `
  SELECT ${count(`event_type = 'rec_impression'`)} AS impressions, ${count(`event_type = 'rec_click'`)} AS clicks,
         ${count(`event_type = 'add_to_cart' AND strategy IS NOT NULL`)} AS "cartAdds"
    FROM engagement.recommendation_event WHERE ${inPeriod('created_at')}`;

const IS_PUBLISHED = `product.listing_status = 'published'`;
const STOCK = `
  SELECT ${count(IS_PUBLISHED)} AS listed, ${count(`${IS_PUBLISHED} AND product.stock > 0`)} AS "inStock",
         ${count(`${IS_PUBLISHED} AND product.stock = 0`)} AS "outOfStock",
         coalesce(sum(product.stock), 0)::integer AS units, ${sumVnd(OWN_VALUE)} AS "valueAtCostVnd",
         ${count(`product.stock > 0 AND product.created_at < now() - interval '${SLOW_DAYS} days' AND NOT EXISTS (
           SELECT 1 FROM orders.order_item line
            WHERE line.product_id = product.id AND line.created_at >= now() - interval '${SLOW_DAYS} days')`)} AS "slowMovers"
    FROM products.product product WHERE ${LISTED}`;
const STOCK_AGES = `
  SELECT ${bandOf('extract(EPOCH FROM now() - product.created_at) / 86400', AGE_DAYS)} AS band, ${count()} AS count,
         ${sumVnd(OWN_VALUE)} AS "amountVnd"
    FROM products.product product WHERE ${LISTED} AND product.stock > 0 GROUP BY band`;
const STOCK_BY_CATEGORY = `
  SELECT coalesce(category.name, '') AS label, sum(product.stock)::integer AS count, ${sumVnd(OWN_VALUE)} AS "amountVnd"
    FROM products.product product ${CATEGORY} WHERE ${LISTED} AND product.stock > 0
   GROUP BY 1 ORDER BY "amountVnd" DESC, count DESC, label`;

/** The best by the first number, then by the next one. */
const ranking = (
  products: readonly RankedProduct[],
  limit: number,
  numbersOf: (product: RankedProduct) => readonly number[],
): RankedProduct[] => {
  const byNumbers = (one: RankedProduct, other: RankedProduct) => {
    const others = numbersOf(other);
    return numbersOf(one).reduce((order, value, index) => order || (others[index] ?? 0) - value, 0);
  };
  return products.toSorted(byNumbers).slice(0, limit);
};

/** What the lists of the page make of the products somebody looked at, wanted or bought. */
export const rankProducts = (products: readonly RankedProduct[]) => {
  const offered = products.filter(({ isArchived }) => !isArchived);
  return {
    bestSellers: ranking(
      products.filter(({ units }) => units > 0),
      10,
      ({ netSalesVnd, units }) => [netSalesVnd, units],
    ),
    viewedNotSold: ranking(
      offered.filter(({ stock, views, units }) => stock > 0 && views > 0 && units === 0),
      8,
      ({ views, cartAdds }) => [views, cartAdds],
    ),
    toRestock: ranking(
      offered.filter(
        ({ stock, isDuplicate, views, cartAdds, wishes }) =>
          stock === 0 && !isDuplicate && views + cartAdds + wishes > 0,
      ),
      10,
      ({ views, cartAdds, wishes }) => [cartAdds * 3 + wishes * 2 + views],
    ),
    mostWished: ranking(
      offered.filter(({ wishes }) => wishes > 0),
      8,
      ({ wishes, views }) => [wishes, views],
    ),
    interest: ranking(
      products.filter(({ views, units }) => views + units > 0),
      40,
      ({ views, units }) => [views + units * 10],
    ),
  };
};

/** What sells, what is only looked at, and what lies on the shelf. */
@Injectable()
export class ProductStatisticsReport {
  constructor(private readonly snapshots: SnapshotReader) {}

  of(period: IPeriod): Promise<ProductStatisticsDto> {
    const before = periodBefore(period);
    return this.snapshots.run(period, async (read) => {
      const [profit] = await read<Omit<ProductStatisticsDto['profit'], 'grossProfitVnd'>>(PROFIT);
      const [recommendations] = await read<ProductStatisticsDto['recommendations']>(RECOMMENDATIONS);
      const [stock] = await read<Omit<ProductStatisticsDto['stock'], 'ageDays' | 'byCategory'>>(STOCK);
      if (!profit || !recommendations || !stock) throw new Error('The report has no totals.');
      return {
        ...{ from: period.from, to: period.to, previousFrom: before.from, previousTo: before.to },
        ...rankProducts(await read<RankedProduct>(ACTIVITY)),
        categories: await read<Slice>(soldBy(`coalesce(category.name, '')`)),
        brands: await read<Slice>(soldBy(`coalesce(trim(product.brand_name), '')`, String(MAX_BRANDS))),
        conditions: await read<Slice>(soldBy(`coalesce(line.model_snapshot ->> 'condition', product.condition, '')`)),
        priceBands: bandsOf(PRICES, await read<IBandRow>(PRICE_BANDS)),
        profit: { ...profit, grossProfitVnd: profit.netSalesVnd - profit.costVnd },
        categoryProfits: await read<Slice>(CATEGORY_PROFITS),
        recommendations,
        stock: {
          ...stock,
          ageDays: bandsOf(AGE_DAYS, await read<IBandRow>(STOCK_AGES)),
          byCategory: await read<Slice>(STOCK_BY_CATEGORY),
        },
      };
    });
  }
}
