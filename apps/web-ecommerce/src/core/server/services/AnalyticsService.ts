import { QueryTypes, Transaction } from 'sequelize';
import DatabaseProvider from '../database/Database.Provider';
import HttpError from '../../../shared/server/utils/HttpError';
import { periodBounds, shopDay } from '../../../shared/finance';
import { LOYALTY_TIERS } from '../../../shared/loyalty-rules';
import {
  bucketKeys,
  customerSegment,
  daysBetween,
  granularityOf,
  type CustomerProfile,
  type AnalyticsReport,
  type AnalyticsTotals,
  type Granularity,
  type RankedProduct,
  type SeriesPoint,
  type Slice,
  type TimeSlot,
} from '../../../shared/analytics';

const TZ = 'Asia/Ho_Chi_Minh';
// A placed order counts unless it was cancelled.
const LIVE = `o.status <> 'CANCELLED'`;
// Browsing that marks a visit: a product or category page, or a search.
const VISIT_EVENTS = `('product_view', 'category_view', 'search')`;
// The share of an order's discount carried by one line, so product and category sales add up to the order's net sales.
const LINE_NET = `oi.quantity * oi."unitPrice"::numeric * (o.subtotal - o.discount) / NULLIF(o.subtotal, 0)`;
const MEMBER_CODE = `'^(M[0-9]{4}|MEMBER)-[0-9]+$'`;
// Price bands of a unit's list price, in VND.
const PRICE_BAND = `CASE WHEN oi."unitPrice" < 500000 THEN '1|Dưới 500k'
                       WHEN oi."unitPrice" < 1000000 THEN '2|500k – 1 triệu'
                       WHEN oi."unitPrice" < 2000000 THEN '3|1 – 2 triệu'
                       WHEN oi."unitPrice" < 3000000 THEN '4|2 – 3 triệu'
                       WHEN oi."unitPrice" < 5000000 THEN '5|3 – 5 triệu'
                       ELSE '6|Từ 5 triệu' END`;
// A product unsold this long while in stock is a slow mover.
const SLOW_DAYS = 60;

type Row = Record<string, unknown>;
type Range = { s: Date; e: Date };

const num = (value: unknown) => {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
};
const whole = (value: unknown) => Math.round(num(value));
// "Thành phố Hồ Chí Minh" and "Hồ Chí Minh" are one province.
const provinceName = (value: unknown) =>
  typeof value === 'string' && value.trim() ? value.trim().replace(/^(Thành phố|TP\.?|Tỉnh)\s+/i, '') : null;
// Slices whose labels carry a sort prefix ("2|1 – 2 triệu"), in that order, without it.
const banded = (rows: Row[]): Slice[] =>
  rows.map((row) => ({
    label: String(row.label).replace(/^\d+\|/, ''),
    value: whole(row.value),
    amountVnd: whole(row.amount),
  }));
const iso = (value: unknown) => (value === null || value === undefined ? null : new Date(String(value)).toISOString());
const text = (value: unknown, max: number) => (typeof value === 'string' ? value.trim().slice(0, max) : '');

// The shop's statistics: sales, orders, products, customers, promotions and operations for a period of shop days,
// each against the previous period of the same length. Read only; one repeatable-read snapshot per report.
export default class AnalyticsService {
  private db = DatabaseProvider.getInstance();

  // One report's queries share one connection, which runs one query at a time: they are queued per transaction.
  private queues = new WeakMap<Transaction, Promise<unknown>>();

  private query<T extends Row>(sql: string, replacements: Row, transaction: Transaction): Promise<T[]> {
    const run = (this.queues.get(transaction) ?? Promise.resolve())
      .catch(() => undefined)
      .then(() =>
        this.db.query<T>(sql, { replacements: { tz: TZ, ...replacements }, type: QueryTypes.SELECT, transaction }),
      );
    this.queues.set(transaction, run);
    return run;
  }

  async report(raw: Record<string, unknown>): Promise<AnalyticsReport> {
    const to = text(raw.to, 10) || shopDay(new Date());
    const from = text(raw.from, 10) || `${to.slice(0, 7)}-01`;
    let bounds: ReturnType<typeof periodBounds>;
    try {
      bounds = periodBounds(from, to);
    } catch {
      throw HttpError.badRequest('Chọn khoảng ngày hợp lệ, tối đa 366 ngày.');
    }
    const current: Range = { s: new Date(`${from}T00:00:00+07:00`), e: bounds.end };
    const previous: Range = { s: bounds.start, e: current.s };
    const granularity = granularityOf(bounds.days);
    return this.db.transaction({ isolationLevel: Transaction.ISOLATION_LEVELS.REPEATABLE_READ }, async (t) => {
      const [now, before, series, previousSeries] = await Promise.all([
        this.totals(current, t),
        this.totals(previous, t),
        this.series(current, bucketKeys(from, to, granularity), granularity, t),
        this.series(previous, bucketKeys(bounds.previousFrom, bounds.previousTo, granularity), granularity, t),
      ]);
      return {
        from,
        to,
        previousFrom: bounds.previousFrom,
        previousTo: bounds.previousTo,
        days: bounds.days,
        granularity,
        generatedAt: new Date().toISOString(),
        current: now,
        previous: before,
        series,
        previousSeries,
        funnel: await this.funnel(current, now, t),
        heatmap: await this.heatmap(current, t),
        sales: await this.sales(current, t),
        products: await this.products(current, t),
        customers: await this.customers(current, t),
        promotions: await this.promotions(current, t),
        operations: await this.operations(current, t),
        searches: await this.searches(current, t),
      };
    });
  }

  private async totals(r: Range, t: Transaction): Promise<AnalyticsTotals> {
    const [orders] = await this.query(
      `SELECT COUNT(*) FILTER (WHERE ${LIVE}) AS orders,
              COUNT(*) AS created,
              COUNT(*) FILTER (WHERE o.status = 'CANCELLED') AS cancelled,
              COALESCE(SUM(o.subtotal - o.discount) FILTER (WHERE ${LIVE}), 0) AS net,
              COALESCE(SUM(o.subtotal) FILTER (WHERE ${LIVE}), 0) AS gross,
              COALESCE(SUM(o.discount) FILTER (WHERE ${LIVE}), 0) AS discount,
              COALESCE(SUM(o."shippingDiscountVnd") FILTER (WHERE ${LIVE}), 0) AS shipping_discount,
              COUNT(DISTINCT o."userId") FILTER (WHERE ${LIVE}) AS buyers,
              COUNT(DISTINCT o."userId") FILTER (
                WHERE ${LIVE} AND EXISTS (
                  SELECT 1 FROM "order" p WHERE p."userId" = o."userId" AND p.status <> 'CANCELLED' AND p."createdAt" < :s
                )
              ) AS returning
         FROM "order" o WHERE o."createdAt" >= :s AND o."createdAt" < :e`,
      r,
      t,
    );
    const [units] = await this.query(
      `SELECT COALESCE(SUM(oi.quantity), 0) AS units
         FROM order_item oi JOIN "order" o ON o.id = oi."orderId"
        WHERE ${LIVE} AND o."createdAt" >= :s AND o."createdAt" < :e`,
      r,
      t,
    );
    const [delivered] = await this.query(
      `SELECT COUNT(*) AS orders, COALESCE(SUM(o.subtotal - o.discount), 0) AS net,
              COALESCE((SELECT SUM(oi.quantity) FROM order_item oi JOIN "order" d ON d.id = oi."orderId"
                         WHERE d.status = 'DELIVERED' AND d."deliveredAt" >= :s AND d."deliveredAt" < :e), 0) AS units
         FROM "order" o WHERE o.status = 'DELIVERED' AND o."deliveredAt" >= :s AND o."deliveredAt" < :e`,
      r,
      t,
    );
    const [people] = await this.query(
      `SELECT (SELECT COUNT(*) FROM "user" WHERE role = 'USER' AND "createdAt" >= :s AND "createdAt" < :e) AS new_customers,
              (SELECT COUNT(DISTINCT "sessionKey") FROM recommendation_event
                WHERE "eventType" IN ${VISIT_EVENTS} AND "createdAt" >= :s AND "createdAt" < :e) AS visitors,
              (SELECT COUNT(*) FROM recommendation_event
                WHERE "eventType" = 'product_view' AND "createdAt" >= :s AND "createdAt" < :e) AS product_views,
              (SELECT COUNT(*) FROM review WHERE "createdAt" >= :s AND "createdAt" < :e) AS reviews,
              (SELECT AVG(rating) FROM review WHERE "createdAt" >= :s AND "createdAt" < :e) AS rating`,
      r,
      t,
    );
    const count = whole(orders.orders);
    const net = whole(orders.net);
    return {
      netSalesVnd: net,
      grossSalesVnd: whole(orders.gross),
      orders: count,
      units: whole(units.units),
      aovVnd: count ? Math.round(net / count) : null,
      deliveredOrders: whole(delivered.orders),
      deliveredUnits: whole(delivered.units),
      deliveredSalesVnd: whole(delivered.net),
      createdOrders: whole(orders.created),
      cancelledOrders: whole(orders.cancelled),
      discountVnd: whole(orders.discount),
      shippingDiscountVnd: whole(orders.shipping_discount),
      newCustomers: whole(people.new_customers),
      buyers: whole(orders.buyers),
      returningBuyers: whole(orders.returning),
      visitors: whole(people.visitors),
      productViews: whole(people.product_views),
      reviews: whole(people.reviews),
      ratingAverage: people.rating === null ? null : Math.round(num(people.rating) * 10) / 10,
    };
  }

  private async series(r: Range, keys: string[], granularity: Granularity, t: Transaction): Promise<SeriesPoint[]> {
    const bucket = (column: string) =>
      `to_char(${column} AT TIME ZONE :tz, '${granularity === 'day' ? 'YYYY-MM-DD' : 'YYYY-MM'}')`;
    const [orders, units, visits, accounts] = await Promise.all([
      this.query(
        `SELECT ${bucket('o."createdAt"')} AS key, COUNT(*) FILTER (WHERE ${LIVE}) AS orders,
                COALESCE(SUM(o.subtotal - o.discount) FILTER (WHERE ${LIVE}), 0) AS net,
                COALESCE(SUM(o.subtotal) FILTER (WHERE ${LIVE}), 0) AS gross,
                COALESCE(SUM(o.discount) FILTER (WHERE ${LIVE}), 0) AS discount,
                COALESCE(SUM(o."shippingDiscountVnd") FILTER (WHERE ${LIVE}), 0) AS freeship,
                COUNT(*) FILTER (WHERE o.status = 'CANCELLED') AS cancelled,
                COUNT(DISTINCT o."userId") FILTER (WHERE ${LIVE}) AS buyers
           FROM "order" o WHERE o."createdAt" >= :s AND o."createdAt" < :e GROUP BY 1`,
        r,
        t,
      ),
      this.query(
        `SELECT ${bucket('o."createdAt"')} AS key, SUM(oi.quantity) AS units
           FROM order_item oi JOIN "order" o ON o.id = oi."orderId"
          WHERE ${LIVE} AND o."createdAt" >= :s AND o."createdAt" < :e GROUP BY 1`,
        r,
        t,
      ),
      this.query(
        `SELECT ${bucket('"createdAt"')} AS key,
                COUNT(DISTINCT "sessionKey") FILTER (WHERE "eventType" IN ${VISIT_EVENTS}) AS visitors,
                COUNT(*) FILTER (WHERE "eventType" = 'product_view') AS views,
                COUNT(*) FILTER (WHERE "eventType" = 'add_to_cart') AS carts
           FROM recommendation_event
          WHERE "eventType" IN ('product_view', 'category_view', 'search', 'add_to_cart')
            AND "createdAt" >= :s AND "createdAt" < :e
          GROUP BY 1`,
        r,
        t,
      ),
      this.query(
        `SELECT ${bucket('"createdAt"')} AS key, COUNT(*) AS accounts
           FROM "user" WHERE role = 'USER' AND "createdAt" >= :s AND "createdAt" < :e GROUP BY 1`,
        r,
        t,
      ),
    ]);
    const byKey = (rows: Row[]) => new Map(rows.map((row) => [String(row.key), row]));
    const o = byKey(orders),
      u = byKey(units),
      v = byKey(visits),
      a = byKey(accounts);
    return keys.map((key) => ({
      key,
      netSalesVnd: whole(o.get(key)?.net),
      orders: whole(o.get(key)?.orders),
      units: whole(u.get(key)?.units),
      visitors: whole(v.get(key)?.visitors),
      grossSalesVnd: whole(o.get(key)?.gross),
      discountVnd: whole(o.get(key)?.discount),
      shippingDiscountVnd: whole(o.get(key)?.freeship),
      cancelledOrders: whole(o.get(key)?.cancelled),
      buyers: whole(o.get(key)?.buyers),
      newAccounts: whole(a.get(key)?.accounts),
      productViews: whole(v.get(key)?.views),
      cartAdds: whole(v.get(key)?.carts),
    }));
  }

  // When and how people buy: weekdays, hours, order sizes and values.
  private async sales(r: Range, t: Transaction): Promise<AnalyticsReport['sales']> {
    const perOrder = `(SELECT o.id, o."createdAt", o.subtotal - o.discount AS net, o."shippingFee",
                              (SELECT COALESCE(SUM(oi.quantity), 0) FROM order_item oi WHERE oi."orderId" = o.id) AS units
                         FROM "order" o WHERE ${LIVE} AND o."createdAt" >= :s AND o."createdAt" < :e)`;
    const [days, hours, values, sizes, [fees]] = await Promise.all([
      this.query(
        `SELECT EXTRACT(ISODOW FROM x."createdAt" AT TIME ZONE :tz)::int - 1 AS slot, COUNT(*) AS orders,
                SUM(x.units) AS units, SUM(x.net) AS net
           FROM ${perOrder} x GROUP BY 1`,
        r,
        t,
      ),
      this.query(
        `SELECT EXTRACT(HOUR FROM x."createdAt" AT TIME ZONE :tz)::int AS slot, COUNT(*) AS orders,
                SUM(x.units) AS units, SUM(x.net) AS net
           FROM ${perOrder} x GROUP BY 1`,
        r,
        t,
      ),
      this.query(
        `SELECT CASE WHEN x.net < 1000000 THEN '1|Dưới 1 triệu'
                     WHEN x.net < 2000000 THEN '2|1 – 2 triệu'
                     WHEN x.net < 3000000 THEN '3|2 – 3 triệu'
                     WHEN x.net < 5000000 THEN '4|3 – 5 triệu'
                     WHEN x.net < 10000000 THEN '5|5 – 10 triệu'
                     ELSE '6|Từ 10 triệu' END AS label, COUNT(*) AS value, SUM(x.net) AS amount
           FROM ${perOrder} x GROUP BY 1 ORDER BY 1`,
        r,
        t,
      ),
      this.query(
        `SELECT CASE WHEN x.units >= 4 THEN '4|Từ 4 mẫu' ELSE x.units || '|' || x.units || ' mẫu' END AS label,
                COUNT(*) AS value, SUM(x.net) AS amount
           FROM ${perOrder} x GROUP BY 1 ORDER BY 1`,
        r,
        t,
      ),
      this.query(`SELECT COALESCE(SUM(x."shippingFee"), 0) AS fee FROM ${perOrder} x`, r, t),
    ]);
    const slots = (rows: Row[], size: number): TimeSlot[] => {
      const list = Array.from({ length: size }, () => ({ orders: 0, units: 0, netSalesVnd: 0 }));
      for (const row of rows) {
        const at = whole(row.slot);
        if (at >= 0 && at < size)
          list[at] = { orders: whole(row.orders), units: whole(row.units), netSalesVnd: whole(row.net) };
      }
      return list;
    };
    return {
      byWeekday: slots(days, 7),
      byHour: slots(hours, 24),
      orderValueBands: banded(values),
      itemsPerOrder: banded(sizes),
      shippingFeeVnd: whole(fees.fee),
    };
  }

  private async funnel(r: Range, totals: AnalyticsTotals, t: Transaction) {
    const [row] = await this.query(
      `SELECT COUNT(DISTINCT "sessionKey") FILTER (WHERE "eventType" = 'product_view') AS viewers,
              COUNT(DISTINCT "sessionKey") FILTER (WHERE "eventType" = 'add_to_cart') AS carts,
              (SELECT COUNT(DISTINCT "userId") FROM checkout_session WHERE "createdAt" >= :s AND "createdAt" < :e) AS checkouts
         FROM recommendation_event WHERE "createdAt" >= :s AND "createdAt" < :e`,
      r,
      t,
    );
    return {
      visitors: totals.visitors,
      productViewers: whole(row.viewers),
      cartSessions: whole(row.carts),
      checkouts: whole(row.checkouts),
      orders: totals.orders,
      delivered: totals.deliveredOrders,
    };
  }

  private async heatmap(r: Range, t: Transaction) {
    const rows = await this.query(
      `SELECT EXTRACT(ISODOW FROM o."createdAt" AT TIME ZONE :tz)::int - 1 AS day,
              EXTRACT(HOUR FROM o."createdAt" AT TIME ZONE :tz)::int AS hour, COUNT(*) AS orders
         FROM "order" o WHERE ${LIVE} AND o."createdAt" >= :s AND o."createdAt" < :e GROUP BY 1, 2`,
      r,
      t,
    );
    const grid = Array.from({ length: 7 }, () => Array<number>(24).fill(0));
    for (const row of rows) grid[whole(row.day)][whole(row.hour)] = whole(row.orders);
    return grid;
  }

  private async products(r: Range, t: Transaction) {
    const ranked = (rows: Row[]): RankedProduct[] =>
      rows.map((row) => ({
        productId: whole(row.id),
        name: String(row.name ?? ''),
        imageUrl: (row.image as string | null) ?? null,
        units: whole(row.units),
        netSalesVnd: whole(row.net),
        views: whole(row.views),
        cartAdds: whole(row.carts),
        wishlists: whole(row.wishes),
        costVnd: row.cost === null || row.cost === undefined ? null : whole(row.cost),
        stock: whole(row.stock),
        sold90d: whole(row.sold90),
      }));
    const interest = `
      LEFT JOIN LATERAL (
        SELECT COUNT(*) FILTER (WHERE e."eventType" = 'product_view') AS views,
               COUNT(*) FILTER (WHERE e."eventType" = 'add_to_cart') AS carts,
               COUNT(*) FILTER (WHERE e."eventType" = 'wishlist_add') AS wishes
          FROM recommendation_event e WHERE e."productId" = p.id AND e."createdAt" >= :s AND e."createdAt" < :e
      ) i ON true`;
    const sold90 = `(SELECT COALESCE(SUM(oi.quantity), 0) FROM order_item oi JOIN "order" o ON o.id = oi."orderId"
                      WHERE oi."productId" = p.id AND ${LIVE} AND o."createdAt" >= now() - interval '90 days')`;
    const [restock, mostWished, priceBands, conditions, [profit], [recs]] = await Promise.all([
      this.query(
        `SELECT p.id, p.name, p."imageUrl" AS image, 0 AS units, 0 AS net, i.views, i.carts, i.wishes, p.stock,
                ${sold90} AS sold90
           FROM product p ${interest}
          WHERE p."isArchived" = false AND p.stock = 0 AND p."catalogCanonicalId" IS NULL
            AND (i.views > 0 OR i.carts > 0 OR i.wishes > 0)
          ORDER BY i.carts * 3 + i.wishes * 2 + i.views DESC LIMIT 10`,
        r,
        t,
      ),
      this.query(
        `SELECT p.id, p.name, p."imageUrl" AS image, 0 AS units, 0 AS net, i.views, i.carts, i.wishes, p.stock
           FROM product p ${interest}
          WHERE p."isArchived" = false AND i.wishes > 0 ORDER BY i.wishes DESC, i.views DESC LIMIT 8`,
        r,
        t,
      ),
      this.query(
        `SELECT ${PRICE_BAND} AS label, SUM(oi.quantity) AS value, ROUND(SUM(${LINE_NET})) AS amount
           FROM order_item oi JOIN "order" o ON o.id = oi."orderId"
          WHERE ${LIVE} AND o."createdAt" >= :s AND o."createdAt" < :e GROUP BY 1 ORDER BY 1`,
        r,
        t,
      ),
      this.query(
        `SELECT COALESCE(oi."modelSnapshot"->>'condition', 'other') AS label, SUM(oi.quantity) AS value,
                ROUND(SUM(${LINE_NET})) AS amount
           FROM order_item oi JOIN "order" o ON o.id = oi."orderId"
          WHERE ${LIVE} AND o."createdAt" >= :s AND o."createdAt" < :e GROUP BY 1 ORDER BY 3 DESC`,
        r,
        t,
      ),
      this.query(
        `SELECT COALESCE(ROUND(SUM(${LINE_NET}) FILTER (WHERE p."partnerId" IS NULL AND p."importPrice" > 0)), 0) AS net,
                COALESCE(SUM(oi.quantity * p."importPrice") FILTER (WHERE p."partnerId" IS NULL AND p."importPrice" > 0), 0) AS cost,
                COALESCE(SUM(oi.quantity) FILTER (WHERE p."partnerId" IS NULL AND p."importPrice" > 0), 0) AS covered,
                COALESCE(SUM(oi.quantity), 0) AS units
           FROM order_item oi JOIN "order" o ON o.id = oi."orderId" LEFT JOIN product p ON p.id = oi."productId"
          WHERE ${LIVE} AND o."createdAt" >= :s AND o."createdAt" < :e`,
        r,
        t,
      ),
      this.query(
        `SELECT COUNT(*) FILTER (WHERE "eventType" = 'rec_impression') AS impressions,
                COUNT(*) FILTER (WHERE "eventType" = 'rec_click') AS clicks,
                COUNT(*) FILTER (WHERE "eventType" = 'add_to_cart' AND strategy IS NOT NULL) AS carts
           FROM recommendation_event WHERE "createdAt" >= :s AND "createdAt" < :e`,
        r,
        t,
      ),
    ]);
    const [topBySales, viewedNotSold, categories, brands, [stock]] = await Promise.all([
      this.query(
        `SELECT p.id, COALESCE(p.name, s.name) AS name, p."imageUrl" AS image, s.units, s.net, i.views, i.carts,
                i.wishes, p.stock,
                CASE WHEN p."partnerId" IS NULL AND p."importPrice" > 0 THEN s.units * p."importPrice" END AS cost
           FROM (SELECT oi."productId" AS id, MAX(oi."productName") AS name, SUM(oi.quantity) AS units,
                        ROUND(SUM(${LINE_NET})) AS net
                   FROM order_item oi JOIN "order" o ON o.id = oi."orderId"
                  WHERE ${LIVE} AND o."createdAt" >= :s AND o."createdAt" < :e GROUP BY oi."productId") s
           JOIN product p ON p.id = s.id ${interest}
          ORDER BY s.net DESC, s.units DESC LIMIT 10`,
        r,
        t,
      ),
      this.query(
        `SELECT p.id, p.name, p."imageUrl" AS image, 0 AS units, 0 AS net, i.views, i.carts, i.wishes, p.stock
           FROM product p ${interest}
          WHERE p."isArchived" = false AND p.stock > 0 AND i.views > 0
            AND NOT EXISTS (SELECT 1 FROM order_item oi JOIN "order" o ON o.id = oi."orderId"
                             WHERE oi."productId" = p.id AND ${LIVE} AND o."createdAt" >= :s AND o."createdAt" < :e)
          ORDER BY i.views DESC, i.carts DESC LIMIT 8`,
        r,
        t,
      ),
      this.query(
        `SELECT COALESCE(c.name, 'Khác') AS label, SUM(oi.quantity) AS value, ROUND(SUM(${LINE_NET})) AS amount
           FROM order_item oi JOIN "order" o ON o.id = oi."orderId"
           LEFT JOIN product p ON p.id = oi."productId" LEFT JOIN category c ON c.id = p."categoryId"
          WHERE ${LIVE} AND o."createdAt" >= :s AND o."createdAt" < :e GROUP BY 1 ORDER BY 3 DESC`,
        r,
        t,
      ),
      this.query(
        `SELECT COALESCE(NULLIF(TRIM(p."brandName"), ''), 'Khác') AS label, SUM(oi.quantity) AS value,
                ROUND(SUM(${LINE_NET})) AS amount
           FROM order_item oi JOIN "order" o ON o.id = oi."orderId" LEFT JOIN product p ON p.id = oi."productId"
          WHERE ${LIVE} AND o."createdAt" >= :s AND o."createdAt" < :e GROUP BY 1 ORDER BY 3 DESC LIMIT 8`,
        r,
        t,
      ),
      this.query(
        `SELECT COUNT(*) FILTER (WHERE "listingStatus" = 'published') AS listed,
                COUNT(*) FILTER (WHERE "listingStatus" = 'published' AND stock > 0) AS in_stock,
                COUNT(*) FILTER (WHERE "listingStatus" = 'published' AND stock = 0) AS out_of_stock,
                COALESCE(SUM(stock) FILTER (WHERE stock > 0), 0) AS units,
                COALESCE(SUM(stock::bigint * COALESCE("importPrice", 0)) FILTER (WHERE stock > 0 AND "partnerId" IS NULL), 0) AS value,
                COUNT(*) FILTER (
                  WHERE stock > 0 AND "createdAt" < now() - make_interval(days => :slow)
                    AND NOT EXISTS (SELECT 1 FROM order_item oi WHERE oi."productId" = product.id
                                     AND oi."createdAt" >= now() - make_interval(days => :slow))
                ) AS slow
           FROM product WHERE "isArchived" = false AND "catalogCanonicalId" IS NULL`,
        { slow: SLOW_DAYS },
        t,
      ),
    ]);
    const [stockAge, stockByCategory, categoryProfit, interestMap] = await Promise.all([
      this.query(
        `SELECT CASE WHEN age < 30 THEN '1|Dưới 30 ngày' WHEN age < 60 THEN '2|30 – 60 ngày'
                     WHEN age < 90 THEN '3|60 – 90 ngày' WHEN age < 180 THEN '4|90 – 180 ngày'
                     ELSE '5|Từ 180 ngày' END AS label,
                COUNT(*) AS value, SUM(value) AS amount
           FROM (SELECT EXTRACT(DAY FROM now() - "createdAt") AS age,
                        stock::bigint * COALESCE(CASE WHEN "partnerId" IS NULL THEN "importPrice" END, 0) AS value
                   FROM product WHERE "isArchived" = false AND "catalogCanonicalId" IS NULL AND stock > 0) x
          GROUP BY 1 ORDER BY 1`,
        r,
        t,
      ),
      this.query(
        `SELECT COALESCE(c.name, 'Khác') AS label, SUM(p.stock) AS value,
                SUM(p.stock::bigint * COALESCE(CASE WHEN p."partnerId" IS NULL THEN p."importPrice" END, 0)) AS amount
           FROM product p LEFT JOIN category c ON c.id = p."categoryId"
          WHERE p."isArchived" = false AND p."catalogCanonicalId" IS NULL AND p.stock > 0
          GROUP BY 1 ORDER BY 3 DESC, 2 DESC`,
        r,
        t,
      ),
      this.query(
        `SELECT COALESCE(c.name, 'Khác') AS label, SUM(oi.quantity) AS value,
                ROUND(SUM(${LINE_NET} - oi.quantity * p."importPrice")) AS amount
           FROM order_item oi JOIN "order" o ON o.id = oi."orderId"
           JOIN product p ON p.id = oi."productId" LEFT JOIN category c ON c.id = p."categoryId"
          WHERE ${LIVE} AND o."createdAt" >= :s AND o."createdAt" < :e
            AND p."partnerId" IS NULL AND p."importPrice" > 0
          GROUP BY 1 ORDER BY 3 DESC`,
        r,
        t,
      ),
      // The most looked-at or best-selling kits of the period, for the interest map.
      this.query(
        `SELECT p.id, p.name, p.stock, COALESCE(i.views, 0) AS views, COALESCE(i.carts, 0) AS carts,
                COALESCE(s.units, 0) AS units, COALESCE(s.net, 0) AS net
           FROM product p
           LEFT JOIN (SELECT "productId" AS id,
                             COUNT(*) FILTER (WHERE "eventType" = 'product_view') AS views,
                             COUNT(*) FILTER (WHERE "eventType" = 'add_to_cart') AS carts
                        FROM recommendation_event
                       WHERE "productId" IS NOT NULL AND "createdAt" >= :s AND "createdAt" < :e GROUP BY 1) i
             ON i.id = p.id
           LEFT JOIN (SELECT oi."productId" AS id, SUM(oi.quantity) AS units, ROUND(SUM(${LINE_NET})) AS net
                        FROM order_item oi JOIN "order" o ON o.id = oi."orderId"
                       WHERE ${LIVE} AND o."createdAt" >= :s AND o."createdAt" < :e GROUP BY 1) s
             ON s.id = p.id
          WHERE COALESCE(i.views, 0) + COALESCE(s.units, 0) > 0
          ORDER BY COALESCE(i.views, 0) + COALESCE(s.units, 0) * 10 DESC LIMIT 40`,
        r,
        t,
      ),
    ]);
    const slices = (rows: Row[]): Slice[] =>
      rows.map((row) => ({ label: String(row.label), value: whole(row.value), amountVnd: whole(row.amount) }));
    return {
      topBySales: ranked(topBySales),
      viewedNotSold: ranked(viewedNotSold),
      categories: slices(categories),
      brands: slices(brands),
      stock: {
        listed: whole(stock.listed),
        inStock: whole(stock.in_stock),
        outOfStock: whole(stock.out_of_stock),
        units: whole(stock.units),
        valueAtCostVnd: whole(stock.value),
        slowMovers: whole(stock.slow),
      },
      restock: ranked(restock),
      mostWished: ranked(mostWished),
      priceBands: slices(priceBands).map((slice) => ({ ...slice, label: slice.label.replace(/^\d\|/, '') })),
      conditions: slices(conditions),
      profit: {
        netSalesVnd: whole(profit.net),
        costVnd: whole(profit.cost),
        grossProfitVnd: whole(profit.net) - whole(profit.cost),
        coveredUnits: whole(profit.covered),
        units: whole(profit.units),
      },
      recommendations: {
        impressions: whole(recs.impressions),
        clicks: whole(recs.clicks),
        cartAdds: whole(recs.carts),
      },
      stockAge: banded(stockAge),
      stockByCategory: slices(stockByCategory),
      categoryProfit: slices(categoryProfit),
      interestMap: interestMap.map((row) => ({
        productId: whole(row.id),
        name: String(row.name ?? ''),
        views: whole(row.views),
        cartAdds: whole(row.carts),
        units: whole(row.units),
        netSalesVnd: whole(row.net),
        stock: whole(row.stock),
      })),
    };
  }

  private async customers(r: Range, t: Transaction) {
    const [top, provinces, [checkouts], abandoned] = await Promise.all([
      this.query(
        `SELECT u.id, TRIM(CONCAT(u."lastName", ' ', u."firstName")) AS name, COUNT(o.id) AS orders,
                SUM(o.subtotal - o.discount) AS spent
           FROM "order" o JOIN "user" u ON u.id = o."userId"
          WHERE ${LIVE} AND o."createdAt" >= :s AND o."createdAt" < :e AND u.role = 'USER'
          GROUP BY u.id ORDER BY 4 DESC LIMIT 8`,
        r,
        t,
      ),
      this.query(
        `SELECT COALESCE(NULLIF(TRIM(o.city), ''), 'Nhận tại shop') AS label, COUNT(*) AS value,
                SUM(o.subtotal - o.discount) AS amount
           FROM "order" o WHERE ${LIVE} AND o."createdAt" >= :s AND o."createdAt" < :e GROUP BY 1 ORDER BY 2 DESC LIMIT 8`,
        r,
        t,
      ),
      this.query(
        `SELECT COUNT(DISTINCT "userId") AS started,
                COUNT(DISTINCT "userId") FILTER (WHERE status = 'COMPLETED') AS completed
           FROM checkout_session WHERE "createdAt" >= :s AND "createdAt" < :e`,
        r,
        t,
      ),
      // Each customer's latest unpaid checkout, unless they placed an order after it.
      this.query(
        `SELECT DISTINCT ON (c."userId") c."userId" AS user_id,
                TRIM(CONCAT(u."lastName", ' ', u."firstName")) AS name, c."totalVnd" AS total, c.status,
                c."createdAt" AS at,
                (SELECT string_agg(COALESCE(p.name, '#' || (item->>'productId')), ', ')
                   FROM jsonb_array_elements(COALESCE(c.payload->'items', '[]'::jsonb)) item
                   LEFT JOIN product p ON p.id = (item->>'productId')::int) AS items
           FROM checkout_session c JOIN "user" u ON u.id = c."userId"
          WHERE c.status IN ('EXPIRED', 'CANCELLED') AND c."createdAt" >= :s AND c."createdAt" < :e
            AND NOT EXISTS (SELECT 1 FROM "order" o WHERE o."userId" = c."userId" AND o."createdAt" >= c."createdAt")
          ORDER BY c."userId", c."createdAt" DESC`,
        r,
        t,
      ),
    ]);
    const [profiles, cohorts, points] = [
      await this.profiles(r, t),
      await this.query(
        `SELECT to_char(u."createdAt" AT TIME ZONE :tz, 'YYYY-MM') AS month, COUNT(*) AS accounts,
                COUNT(*) FILTER (WHERE b.orders > 0) AS buyers, COUNT(*) FILTER (WHERE b.orders > 1) AS repeat,
                COALESCE(SUM(b.spent), 0) AS spent
           FROM "user" u
           LEFT JOIN (SELECT "userId", COUNT(*) AS orders, SUM(subtotal - discount) AS spent FROM "order"
                       WHERE status <> 'CANCELLED' AND "createdAt" < :e GROUP BY 1) b ON b."userId" = u.id
          WHERE u.role = 'USER' AND u."createdAt" < :e
          GROUP BY 1 ORDER BY 1 DESC LIMIT 12`,
        r,
        t,
      ),
      await this.query(
        `SELECT COALESCE(SUM("lifetimeDelta") FILTER (WHERE "lifetimeDelta" > 0 AND "createdAt" >= :s), 0) AS earned,
                COALESCE(SUM("usedDelta") FILTER (WHERE "usedDelta" > 0 AND "createdAt" >= :s), 0) AS used
           FROM loyalty_ledger WHERE "createdAt" < :e`,
        r,
        t,
      ),
    ];
    const recent = abandoned
      .map((row) => ({
        userId: whole(row.user_id),
        name: String(row.name || `#${row.user_id}`),
        items: String(row.items ?? ''),
        totalVnd: whole(row.total),
        at: new Date(String(row.at)).toISOString(),
        status: String(row.status),
      }))
      .sort((a, b) => b.at.localeCompare(a.at));
    return {
      profiles,
      cohorts: cohorts.map((row) => ({
        month: String(row.month),
        accounts: whole(row.accounts),
        buyers: whole(row.buyers),
        repeat: whole(row.repeat),
        spentVnd: whole(row.spent),
      })),
      points: {
        earned: whole(points[0]?.earned),
        used: whole(points[0]?.used),
        outstanding: profiles.reduce((sum, profile) => sum + profile.pointsAvailable, 0),
      },
      checkouts: {
        started: whole(checkouts.started),
        completed: whole(checkouts.completed),
        abandoned: recent.length,
        abandonedVnd: recent.reduce((sum, row) => sum + row.totalVnd, 0),
        recent: recent.slice(0, 12),
      },
      top: top.map((row) => ({
        userId: whole(row.id),
        name: String(row.name || `#${row.id}`),
        orders: whole(row.orders),
        spentVnd: whole(row.spent),
      })),
      provinces: provinces.map((row) => ({
        label: String(row.label),
        value: whole(row.value),
        amountVnd: whole(row.amount),
      })),
    };
  }

  // Every customer account with their lifetime record up to the end of the period and their activity in it.
  private async profiles(r: Range, t: Transaction): Promise<CustomerProfile[]> {
    const rows = await this.query(
      `WITH o AS (
         SELECT "userId" AS uid,
                COUNT(*) FILTER (WHERE status <> 'CANCELLED') AS orders,
                COUNT(*) FILTER (WHERE status = 'CANCELLED') AS cancelled,
                COALESCE(SUM(subtotal - discount) FILTER (WHERE status <> 'CANCELLED'), 0) AS spent,
                MIN("createdAt") FILTER (WHERE status <> 'CANCELLED') AS first_at,
                MAX("createdAt") FILTER (WHERE status <> 'CANCELLED') AS last_at,
                COUNT(*) FILTER (WHERE status <> 'CANCELLED' AND "createdAt" >= :s) AS p_orders,
                COALESCE(SUM(subtotal - discount) FILTER (WHERE status <> 'CANCELLED' AND "createdAt" >= :s), 0) AS p_spent,
                (array_agg(NULLIF(TRIM(city), '') ORDER BY "createdAt" DESC)
                   FILTER (WHERE status <> 'CANCELLED' AND NULLIF(TRIM(city), '') IS NOT NULL))[1] AS city,
                (array_agg(CASE WHEN "directSale" IS NOT NULL THEN 'counter'
                                 ELSE COALESCE(NULLIF(LOWER(TRIM("utmSource")), ''), 'direct') END ORDER BY "createdAt")
                   FILTER (WHERE status <> 'CANCELLED'))[1] AS first_source
           FROM "order" WHERE "userId" IS NOT NULL AND "createdAt" < :e GROUP BY 1),
       ev AS (
         SELECT "userId" AS uid,
                COUNT(DISTINCT "sessionKey") FILTER (WHERE "eventType" IN ${VISIT_EVENTS} AND "createdAt" >= :s) AS visits,
                COUNT(*) FILTER (WHERE "eventType" = 'product_view' AND "createdAt" >= :s) AS views,
                COUNT(*) FILTER (WHERE "eventType" = 'add_to_cart' AND "createdAt" >= :s) AS carts,
                COUNT(*) FILTER (WHERE "eventType" = 'search' AND "createdAt" >= :s) AS searches,
                MAX("createdAt") AS last_seen
           FROM recommendation_event WHERE "userId" IS NOT NULL AND "createdAt" < :e GROUP BY 1),
       interest AS (
         SELECT uid, string_agg(name, ', ' ORDER BY n DESC) AS names FROM (
           SELECT e."userId" AS uid, p.name, COUNT(*) AS n,
                  ROW_NUMBER() OVER (PARTITION BY e."userId" ORDER BY COUNT(*) DESC, p.name) AS rn
             FROM recommendation_event e JOIN product p ON p.id = e."productId"
            WHERE e."userId" IS NOT NULL AND e."eventType" IN ('product_view', 'add_to_cart', 'wishlist_add')
              AND e."createdAt" >= :s AND e."createdAt" < :e
            GROUP BY 1, 2) x
          WHERE rn <= 3 GROUP BY uid),
       pts AS (
         SELECT "userId" AS uid, SUM("balanceDelta") AS balance, SUM("lifetimeDelta") AS lifetime
           FROM loyalty_ledger WHERE "createdAt" < :e GROUP BY 1)
       SELECT u.id, TRIM(CONCAT(u."lastName", ' ', u."firstName")) AS name, u.email, NULLIF(TRIM(u.phone), '') AS phone,
              u.gender, u."createdAt" AS joined, u."googleSubject" IS NOT NULL AS google,
              o.orders, o.cancelled, o.spent, o.first_at, o.last_at, o.p_orders, o.p_spent, o.city, o.first_source,
              ev.visits, ev.views, ev.carts, ev.searches, ev.last_seen, interest.names AS interests,
              pts.balance, pts.lifetime,
              (SELECT COUNT(*) FROM wishlist_item w WHERE w."userId" = u.id AND w."createdAt" < :e) AS wishlist,
              (SELECT COUNT(*) FROM restock_subscription rs WHERE rs."userId" = u.id AND rs.active) AS restock,
              (SELECT COUNT(*) FROM review rv WHERE rv."userId" = u.id AND rv."createdAt" < :e) AS reviews,
              (SELECT COUNT(*) FROM return_request rr WHERE rr."userId" = u.id AND rr."createdAt" < :e) AS returns,
              (SELECT a.delivery->>'provinceName' FROM customer_address a WHERE a."userId" = u.id
                ORDER BY a."updatedAt" DESC LIMIT 1) AS address_province
         FROM "user" u
         LEFT JOIN o ON o.uid = u.id
         LEFT JOIN ev ON ev.uid = u.id
         LEFT JOIN interest ON interest.uid = u.id
         LEFT JOIN pts ON pts.uid = u.id
        WHERE u.role = 'USER' AND u."createdAt" < :e
        ORDER BY GREATEST(o.last_at, ev.last_seen, u."createdAt") DESC NULLS LAST
        LIMIT 2000`,
      r,
      t,
    );
    const end = r.e.toISOString();
    return rows.map((row) => {
      const orders = whole(row.orders);
      const spent = whole(row.spent);
      const lifetime = Math.max(0, whole(row.lifetime));
      const lastOrderAt = iso(row.last_at);
      const profile = {
        userId: whole(row.id),
        name: String(row.name || `#${row.id}`),
        email: String(row.email ?? ''),
        phone: row.phone ? String(row.phone) : null,
        gender: row.gender === 'M' || row.gender === 'F' ? (row.gender as 'M' | 'F') : null,
        joinedAt: iso(row.joined) ?? end,
        signup: row.google ? ('google' as const) : ('email' as const),
        tier: [...LOYALTY_TIERS].reverse().find((item) => lifetime >= item.points)!.name,
        pointsAvailable: Math.max(0, whole(row.balance)),
        pointsLifetime: lifetime,
        orders,
        spentVnd: spent,
        aovVnd: orders ? Math.round(spent / orders) : null,
        firstOrderAt: iso(row.first_at),
        lastOrderAt,
        daysSinceOrder: lastOrderAt ? daysBetween(lastOrderAt, end) : null,
        periodOrders: whole(row.p_orders),
        periodSpentVnd: whole(row.p_spent),
        cancelled: whole(row.cancelled),
        returns: whole(row.returns),
        reviews: whole(row.reviews),
        visits: whole(row.visits),
        views: whole(row.views),
        cartAdds: whole(row.carts),
        searches: whole(row.searches),
        wishlist: whole(row.wishlist),
        restockAlerts: whole(row.restock),
        lastSeenAt: iso(row.last_seen),
        province: provinceName(row.city) ?? provinceName(row.address_province),
        firstSource: (row.first_source as string | null) || null,
        interests: String(row.interests ?? ''),
      };
      return { ...profile, segment: customerSegment(profile, r.s, r.e) };
    });
  }

  private async promotions(r: Range, t: Transaction) {
    const voucher = `COALESCE(ROUND((o."benefitSnapshot"->'voucher'->>'discountVnd')::numeric), 0)`;
    const [[row], codes] = await Promise.all([
      this.query(
        `SELECT COALESCE(SUM(${voucher}) FILTER (WHERE o."benefitSnapshot"->'voucher'->>'source' = 'member'), 0) AS member,
                COALESCE(SUM(${voucher}) FILTER (WHERE COALESCE(o."benefitSnapshot"->'voucher'->>'source', '') <> 'member'), 0) AS voucher,
                COALESCE(SUM(COALESCE(ROUND((o."benefitSnapshot"->'rank'->>'discountVnd')::numeric), 0)), 0) AS rank,
                COALESCE(SUM(o.discount), 0) AS discount,
                COALESCE(SUM(o."shippingDiscountVnd"), 0) AS freeship,
                COALESCE(SUM(o."pointsUsed"), 0) AS points
           FROM "order" o WHERE ${LIVE} AND o."createdAt" >= :s AND o."createdAt" < :e`,
        r,
        t,
      ),
      this.query(
        `SELECT code, COUNT(*) AS orders, SUM(amount) AS discount FROM (
            SELECT CASE WHEN o."couponCode" ~ ${MEMBER_CODE} THEN 'Mã thành viên' ELSE o."couponCode" END AS code,
                   COALESCE(ROUND((o."benefitSnapshot"->'voucher'->>'discountVnd')::numeric), o.discount) AS amount
              FROM "order" o WHERE ${LIVE} AND o."createdAt" >= :s AND o."createdAt" < :e AND o."couponCode" IS NOT NULL
            UNION ALL
            SELECT o."freeshipCode", o."shippingDiscountVnd"
              FROM "order" o WHERE ${LIVE} AND o."createdAt" >= :s AND o."createdAt" < :e AND o."freeshipCode" IS NOT NULL
          ) c GROUP BY code ORDER BY 2 DESC, 3 DESC LIMIT 10`,
        r,
        t,
      ),
    ]);
    const split = await this.query(
      `SELECT (o.discount > 0 OR o."shippingDiscountVnd" > 0 OR COALESCE(o."pointsUsed", 0) > 0) AS discounted,
              COUNT(*) AS orders, COALESCE(SUM(o.subtotal - o.discount), 0) AS net,
              COALESCE(SUM((SELECT SUM(oi.quantity) FROM order_item oi WHERE oi."orderId" = o.id)), 0) AS units
         FROM "order" o WHERE ${LIVE} AND o."createdAt" >= :s AND o."createdAt" < :e GROUP BY 1`,
      r,
      t,
    );
    const half = (discounted: boolean) => {
      const found = split.find((item) => Boolean(item.discounted) === discounted);
      return { orders: whole(found?.orders), netSalesVnd: whole(found?.net), units: whole(found?.units) };
    };
    const member = whole(row.member),
      other = whole(row.voucher),
      rank = whole(row.rank);
    return {
      breakdown: [
        { label: 'member', value: member },
        { label: 'voucher', value: other },
        { label: 'rank', value: rank },
        { label: 'legacy', value: Math.max(0, whole(row.discount) - member - other - rank) },
        { label: 'freeship', value: whole(row.freeship) },
      ].filter((slice) => slice.value > 0),
      codes: codes.map((code) => ({
        code: String(code.code),
        orders: whole(code.orders),
        discountVnd: whole(code.discount),
      })),
      pointsRedeemed: whole(row.points),
      withDiscount: half(true),
      withoutDiscount: half(false),
    };
  }

  private async operations(r: Range, t: Transaction) {
    const group = (expression: string, where = LIVE) =>
      this.query(
        `SELECT ${expression} AS label, COUNT(*) AS value, SUM(o.subtotal - o.discount) AS amount
           FROM "order" o WHERE ${where} AND o."createdAt" >= :s AND o."createdAt" < :e GROUP BY 1 ORDER BY 2 DESC`,
        r,
        t,
      );
    const [fulfillment, plans, channels, sources, reasons, [timing]] = await Promise.all([
      group(`COALESCE(o."fulfillmentMethod", 'OTHER')`),
      group(`CASE WHEN o."directSale" IS NOT NULL THEN 'counter' ELSE COALESCE(o."paymentPlan", 'other') END`),
      group(`CASE WHEN o."directSale" IS NOT NULL OR o."createdByUserId" IS NOT NULL AND o."createdByUserId" <> o."userId"
                  THEN 'counter' ELSE 'web' END`),
      group(`COALESCE(NULLIF(LOWER(TRIM(o."utmSource")), ''), 'direct')`),
      group(`COALESCE(NULLIF(o."cancelReason", ''), 'other')`, `o.status = 'CANCELLED'`),
      this.query(
        `SELECT (SELECT AVG(EXTRACT(EPOCH FROM (o."confirmedAt" - o."createdAt"))) / 3600 FROM "order" o
                  WHERE o."confirmedAt" IS NOT NULL AND o."createdAt" >= :s AND o."createdAt" < :e) AS confirm_hours,
                (SELECT AVG(EXTRACT(EPOCH FROM (o."deliveredAt" - o."createdAt"))) / 86400 FROM "order" o
                  WHERE o.status = 'DELIVERED' AND o."deliveredAt" >= :s AND o."deliveredAt" < :e) AS delivery_days,
                (SELECT COUNT(*) FROM return_request WHERE "createdAt" >= :s AND "createdAt" < :e) AS returns`,
        r,
        t,
      ),
    ]);
    const [statuses, payments, payers, confirm, delivery, returns] = await Promise.all([
      group(`o.status`, 'true'),
      group(`COALESCE(o."paymentStatus", 'PENDING')`),
      group(
        `COALESCE(o."shippingFeePayer", CASE WHEN o."fulfillmentMethod" = 'DIRECT_MEETING' THEN 'none' ELSE 'customer' END)`,
      ),
      this.query(
        `SELECT CASE WHEN h < 1 THEN '1|Dưới 1 giờ' WHEN h < 4 THEN '2|1 – 4 giờ' WHEN h < 12 THEN '3|4 – 12 giờ'
                     WHEN h < 24 THEN '4|12 – 24 giờ' ELSE '5|Hơn 1 ngày' END AS label, COUNT(*) AS value, 0 AS amount
           FROM (SELECT EXTRACT(EPOCH FROM (o."confirmedAt" - o."createdAt")) / 3600 AS h FROM "order" o
                  WHERE o."confirmedAt" IS NOT NULL AND o."createdAt" >= :s AND o."createdAt" < :e) x
          GROUP BY 1 ORDER BY 1`,
        r,
        t,
      ),
      this.query(
        `SELECT CASE WHEN d <= 2 THEN '1|Trong 2 ngày' WHEN d <= 4 THEN '2|3 – 4 ngày' WHEN d <= 7 THEN '3|5 – 7 ngày'
                     ELSE '4|Hơn 7 ngày' END AS label, COUNT(*) AS value, 0 AS amount
           FROM (SELECT EXTRACT(EPOCH FROM (o."deliveredAt" - o."createdAt")) / 86400 AS d FROM "order" o
                  WHERE o.status = 'DELIVERED' AND o."deliveredAt" >= :s AND o."deliveredAt" < :e) x
          GROUP BY 1 ORDER BY 1`,
        r,
        t,
      ),
      this.query(
        `SELECT status AS label, COUNT(*) AS value, 0 AS amount FROM return_request
          WHERE "createdAt" >= :s AND "createdAt" < :e GROUP BY 1 ORDER BY 2 DESC`,
        r,
        t,
      ),
    ]);
    const slices = (rows: Row[]): Slice[] =>
      rows.map((row) => ({ label: String(row.label), value: whole(row.value), amountVnd: whole(row.amount) }));
    const round1 = (value: unknown) =>
      value === null || value === undefined ? null : Math.round(num(value) * 10) / 10;
    return {
      fulfillment: slices(fulfillment),
      paymentPlans: slices(plans),
      channels: slices(channels),
      sources: slices(sources),
      cancelReasons: slices(reasons),
      confirmHoursAverage: round1(timing.confirm_hours),
      deliveryDaysAverage: round1(timing.delivery_days),
      returns: whole(timing.returns),
      statuses: slices(statuses),
      paymentStatuses: slices(payments),
      shippingPayers: slices(payers),
      confirmBands: banded(confirm),
      deliveryBands: banded(delivery),
      returnStatuses: slices(returns),
    };
  }

  private async searches(r: Range, t: Transaction) {
    const rows = await this.query(
      `SELECT LOWER(TRIM("searchQuery")) AS query, COUNT(*) AS count FROM recommendation_event
        WHERE "eventType" = 'search' AND COALESCE(TRIM("searchQuery"), '') <> '' AND "createdAt" >= :s AND "createdAt" < :e
        GROUP BY 1 ORDER BY 2 DESC LIMIT 10`,
      r,
      t,
    );
    return rows.map((row) => ({ query: String(row.query), count: whole(row.count) }));
  }
}
