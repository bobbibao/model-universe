import { Injectable } from '@nestjs/common';
import type { IPeriod } from '#common/domain/period.js';
import { periodBefore } from './business-report.js';
import { bandOf, count, inPeriod, LIVE, NET, PLACED, SOLD_LINES, sumVnd, VISITS } from './placed-orders.sql.js';
import { type Range, type Read, SnapshotReader } from './snapshot.reader.js';
import { bandsOf, bucketsOf, type Granularity, granularityOf, type IBandRow } from './statistics.js';
import type { PlacedOrdersDto } from '../dto/statistics.dto.js';

type Totals = PlacedOrdersDto['current'];
type Point = PlacedOrdersDto['series'][number];
type Slice = PlacedOrdersDto['operations']['statuses'][number];

const ORDER_VALUES = [1, 2, 3, 5, 10].map((millions) => millions * 1_000_000);
const ORDER_SIZES = [1, 2, 3, 4];
const CONFIRM_HOURS = [1, 4, 12, 24];
const DELIVERY_DAYS = [2, 4, 7];
const MAX_CODES = 10;
const MAX_SEARCHES = 10;

const ORDERS = 'FROM orders."order" sale';
const UNITS = '(SELECT coalesce(sum(quantity), 0) FROM orders.order_item WHERE order_id = sale.id)';
const HAS_BUYER_BEFORE = `EXISTS (
  SELECT 1 FROM orders."order" earlier
   WHERE earlier.user_id = sale.user_id AND earlier.status <> 'CANCELLED' AND earlier.created_at < :startsAt)`;
const IS_COUNTER = `sale.direct_sale IS NOT NULL OR sale.created_by_user_id <> sale.user_id`;
const EVENTS = `engagement.recommendation_event WHERE ${inPeriod('created_at')}`;
const NEW_CUSTOMERS = `identity."user" WHERE role = 'USER' AND ${inPeriod('created_at')}`;

const TOTALS = `
  SELECT placed.*, units.*, delivered.*, accounts.*, events.*, reviews.*
    FROM (SELECT ${sumVnd(NET, LIVE)} AS "netSalesVnd", ${sumVnd('sale.subtotal_vnd', LIVE)} AS "grossSalesVnd",
                 ${sumVnd('sale.discount_vnd', LIVE)} AS "discountVnd",
                 ${sumVnd('sale.shipping_discount_vnd', LIVE)} AS "shippingDiscountVnd",
                 ${sumVnd('sale.shipping_fee_vnd', LIVE)} AS "shippingFeeVnd",
                 ${count(LIVE)} AS orders, ${count()} AS "createdOrders",
                 ${count(`sale.status = 'CANCELLED'`)} AS "cancelledOrders",
                 (count(DISTINCT sale.user_id) FILTER (WHERE ${LIVE}))::integer AS buyers,
                 (count(DISTINCT sale.user_id) FILTER (WHERE ${LIVE} AND ${HAS_BUYER_BEFORE}))::integer AS "returningBuyers"
            ${ORDERS} WHERE ${inPeriod('sale.created_at')}) placed,
         (SELECT coalesce(sum(line.quantity), 0)::integer AS units FROM ${SOLD_LINES} WHERE ${PLACED}) units,
         (SELECT ${count()} AS "deliveredOrders", ${sumVnd(NET)} AS "deliveredSalesVnd",
                 coalesce(sum(${UNITS}), 0)::integer AS "deliveredUnits"
            ${ORDERS} WHERE sale.status = 'DELIVERED' AND ${inPeriod('sale.delivered_at')}) delivered,
         (SELECT ${count()} AS "newCustomers" FROM ${NEW_CUSTOMERS}) accounts,
         (SELECT (count(DISTINCT session_key) FILTER (WHERE ${VISITS}))::integer AS visitors,
                 ${count(`event_type = 'product_view'`)} AS "productViews" FROM ${EVENTS}) events,
         (SELECT ${count()} AS reviews, round(avg(rating), 1)::float8 AS "ratingAverage"
            FROM engagement.review WHERE ${inPeriod('created_at')}) reviews`;

const seriesQuery = (granularity: Granularity): string => {
  const format = granularity === 'day' ? 'YYYY-MM-DD' : 'YYYY-MM';
  const key = (column: string) => `to_char(${column} AT TIME ZONE 'Asia/Ho_Chi_Minh', '${format}') AS key`;
  return `
    WITH placed AS (
      SELECT ${key('sale.created_at')}, ${sumVnd(NET, LIVE)} AS "netSalesVnd", ${count(LIVE)} AS orders,
             ${sumVnd('sale.subtotal_vnd', LIVE)} AS "grossSalesVnd",
             ${sumVnd('sale.discount_vnd', LIVE)} AS "discountVnd",
             ${sumVnd('sale.shipping_discount_vnd', LIVE)} AS "shippingDiscountVnd",
             ${count(`sale.status = 'CANCELLED'`)} AS "cancelledOrders",
             (count(DISTINCT sale.user_id) FILTER (WHERE ${LIVE}))::integer AS buyers,
             coalesce(sum(${UNITS}) FILTER (WHERE ${LIVE}), 0)::integer AS units
        ${ORDERS} WHERE ${inPeriod('sale.created_at')} GROUP BY key),
    events AS (
      SELECT ${key('created_at')}, (count(DISTINCT session_key) FILTER (WHERE ${VISITS}))::integer AS visitors,
             ${count(`event_type = 'product_view'`)} AS "productViews",
             ${count(`event_type = 'add_to_cart'`)} AS "cartAdds"
        FROM ${EVENTS} GROUP BY key),
    accounts AS (SELECT ${key('created_at')}, ${count()} AS "newCustomers" FROM ${NEW_CUSTOMERS} GROUP BY key)
    SELECT * FROM placed FULL JOIN events USING (key) FULL JOIN accounts USING (key)`;
};

const FUNNEL = `
  SELECT (count(DISTINCT session_key) FILTER (WHERE event_type = 'product_view'))::integer AS "productViewers",
         (count(DISTINCT session_key) FILTER (WHERE event_type = 'add_to_cart'))::integer AS "cartSessions",
         (SELECT count(DISTINCT user_id)::integer FROM checkout.checkout_session
           WHERE ${inPeriod('created_at')}) AS checkouts
    FROM ${EVENTS}`;

const HOURS = `
  SELECT extract(ISODOW FROM placed_at)::integer - 1 AS weekday, extract(HOUR FROM placed_at)::integer AS hour,
         ${count()} AS orders, sum(units)::integer AS units, ${sumVnd('net')} AS "netSalesVnd"
    FROM (SELECT sale.created_at AT TIME ZONE 'Asia/Ho_Chi_Minh' AS placed_at, ${UNITS} AS units, ${NET} AS net
            ${ORDERS} WHERE ${PLACED}) placed
   GROUP BY weekday, hour ORDER BY weekday, hour`;

const bandsQuery = (value: string, edges: readonly number[], where = PLACED): string => `
  SELECT ${bandOf(value, edges)} AS band, ${count()} AS count, ${sumVnd(NET)} AS "amountVnd"
    ${ORDERS} WHERE ${where} GROUP BY band`;

const slicesQuery = (label: string, where = PLACED): string => `
  SELECT ${label} AS label, ${count()} AS count, ${sumVnd(NET)} AS "amountVnd"
    ${ORDERS} WHERE ${where} GROUP BY 1 ORDER BY count DESC, label`;

const VOUCHER = `coalesce((sale.benefit_snapshot #>> '{voucher,discountVnd}')::float8, 0)`;
const RANK = `coalesce((sale.benefit_snapshot #>> '{rank,discountVnd}')::float8, 0)`;
const IS_MEMBER = `sale.benefit_snapshot #>> '{voucher,source}' IS NOT DISTINCT FROM 'member'`;
const PROMOTIONS = `
  SELECT ${sumVnd(VOUCHER, IS_MEMBER)} AS "memberVnd", ${sumVnd(VOUCHER, `NOT (${IS_MEMBER})`)} AS "voucherVnd",
         ${sumVnd(RANK)} AS "rankVnd", ${sumVnd('sale.shipping_discount_vnd')} AS "shippingVnd",
         greatest(${sumVnd(`sale.discount_vnd - ${VOUCHER} - ${RANK}`)}, 0) AS "unclassifiedVnd"
    ${ORDERS} WHERE ${PLACED}`;
// Every member has a code of their own: "MEMBER-12" of old orders, or "M1026-12".
const CODES = `
  SELECT CASE WHEN code !~ '^(M[0-9]{4}|MEMBER)-[0-9]+$' THEN code END AS code, ${count()} AS orders,
         ${sumVnd('amount')} AS "discountVnd"
    FROM (SELECT sale.coupon_code AS code,
                 coalesce((sale.benefit_snapshot #>> '{voucher,discountVnd}')::float8, sale.discount_vnd) AS amount
            ${ORDERS} WHERE ${PLACED} AND sale.coupon_code IS NOT NULL
          UNION ALL
          SELECT sale.freeship_code, sale.shipping_discount_vnd
            ${ORDERS} WHERE ${PLACED} AND sale.freeship_code IS NOT NULL) used
   GROUP BY 1 ORDER BY orders DESC, "discountVnd" DESC, code LIMIT ${MAX_CODES}`;
const DISCOUNTED = `
  SELECT sale.discount_vnd > 0 OR sale.shipping_discount_vnd > 0 OR coalesce(sale.points_used, 0) > 0 AS "isDiscounted",
         ${count()} AS orders, sum(${UNITS})::integer AS units, ${sumVnd(NET)} AS "netSalesVnd"
    ${ORDERS} WHERE ${PLACED} GROUP BY 1`;

const HOURS_TO_CONFIRM = 'extract(EPOCH FROM sale.confirmed_at - sale.created_at) / 3600';
const DAYS_TO_DELIVER = 'extract(EPOCH FROM sale.delivered_at - sale.created_at) / 86400';
const CONFIRMED = `sale.confirmed_at IS NOT NULL AND ${inPeriod('sale.created_at')}`;
const DELIVERED = `sale.status = 'DELIVERED' AND ${inPeriod('sale.delivered_at')}`;
const averageQuery = (value: string, where: string): string =>
  `SELECT round(avg(${value})::numeric, 1)::float8 AS average ${ORDERS} WHERE ${where}`;
const RETURNS = `
  SELECT status AS label, ${count()} AS count, 0 AS "amountVnd" FROM returns.return_request
   WHERE ${inPeriod('created_at')} GROUP BY status ORDER BY count DESC, label`;
const SEARCHES = `
  SELECT lower(trim(search_query)) AS query, ${count()} AS count FROM ${EVENTS}
     AND event_type = 'search' AND trim(search_query) <> ''
   GROUP BY 1 ORDER BY count DESC, query LIMIT ${MAX_SEARCHES}`;

const EMPTY_POINT = {
  ...{ grossSalesVnd: 0, discountVnd: 0, shippingDiscountVnd: 0 },
  ...{ netSalesVnd: 0, orders: 0, units: 0, cancelledOrders: 0, buyers: 0, newCustomers: 0 },
  ...{ visitors: 0, productViews: 0, cartAdds: 0 },
};
const NOTHING = { orders: 0, units: 0, netSalesVnd: 0 };

/** One row always comes back from a query that only aggregates. */
const one = async <T extends object>(rows: Promise<T[]>): Promise<T> => {
  const [row] = await rows;
  if (!row) throw new Error('The report has no totals.');
  return row;
};

/** What customers looked for, ordered and paid less for, by the day an order was placed. */
@Injectable()
export class PlacedOrdersReport {
  constructor(private readonly snapshots: SnapshotReader) {}

  of(period: IPeriod): Promise<PlacedOrdersDto> {
    const before = periodBefore(period);
    const granularity = granularityOf(period);
    return this.snapshots.run(period, async (read) => {
      const current = await this.totals(read, period);
      return {
        ...{ from: period.from, to: period.to, previousFrom: before.from, previousTo: before.to },
        granularity,
        current,
        previous: await this.totals(read, before),
        series: await this.series(read, period, granularity),
        previousSeries: await this.series(read, before, granularity),
        funnel: {
          ...(await one(
            read<Pick<PlacedOrdersDto['funnel'], 'productViewers' | 'cartSessions' | 'checkouts'>>(FUNNEL),
          )),
          ...{ visitors: current.visitors, orders: current.orders, deliveredOrders: current.deliveredOrders },
        },
        hours: await read<PlacedOrdersDto['hours'][number]>(HOURS),
        orderValues: bandsOf(ORDER_VALUES, await read<IBandRow>(bandsQuery(NET, ORDER_VALUES))),
        orderSizes: bandsOf(ORDER_SIZES, await read<IBandRow>(bandsQuery(UNITS, ORDER_SIZES))),
        promotions: await this.promotions(read),
        operations: await this.operations(read),
        searches: await read<PlacedOrdersDto['searches'][number]>(SEARCHES),
      };
    });
  }

  private async totals(read: Read, { startsAt, endsAt }: Range): Promise<Totals> {
    const totals = await one(read<Omit<Totals, 'aovVnd'>>(TOTALS, { startsAt, endsAt }));
    const { orders, netSalesVnd } = totals;
    return { ...totals, aovVnd: orders === 0 ? null : Math.round(netSalesVnd / orders) };
  }

  private async series(read: Read, period: IPeriod, granularity: Granularity): Promise<Point[]> {
    const { startsAt, endsAt } = period;
    const rows = await read<Record<keyof Point, number | string | null>>(seriesQuery(granularity), {
      ...{ startsAt, endsAt },
    });
    const byKey = new Map(rows.map((row) => [row.key, row]));
    return bucketsOf(period, granularity).map((key) => {
      const known = Object.entries(byKey.get(key) ?? {}).filter(([, value]) => value !== null);
      return { ...EMPTY_POINT, ...Object.fromEntries(known), key };
    });
  }

  private async promotions(read: Read): Promise<PlacedOrdersDto['promotions']> {
    const halves = await read<{ isDiscounted: boolean; orders: number; units: number; netSalesVnd: number }>(
      DISCOUNTED,
    );
    const half = (isWanted: boolean) => {
      const { orders, units, netSalesVnd } = halves.find(({ isDiscounted }) => isDiscounted === isWanted) ?? NOTHING;
      return { orders, units, netSalesVnd };
    };
    return {
      ...(await one(
        read<Omit<PlacedOrdersDto['promotions'], 'codes' | 'withDiscount' | 'withoutDiscount'>>(PROMOTIONS),
      )),
      codes: await read<PlacedOrdersDto['promotions']['codes'][number]>(CODES),
      withDiscount: half(true),
      withoutDiscount: half(false),
    };
  }

  private async operations(read: Read): Promise<PlacedOrdersDto['operations']> {
    const slices = (label: string, where?: string) => read<Slice>(slicesQuery(label, where));
    const average = async (value: string, where: string) =>
      (await one(read<{ average: number | null }>(averageQuery(value, where)))).average;
    return {
      statuses: await slices('sale.status', inPeriod('sale.created_at')),
      paymentStatuses: await slices('sale.payment_status'),
      paymentPlans: await slices(
        `CASE WHEN sale.direct_sale IS NOT NULL THEN 'counter' ELSE coalesce(sale.payment_plan, 'other') END`,
      ),
      fulfillmentMethods: await slices(`coalesce(sale.fulfillment_method, 'OTHER')`),
      shippingPayers: await slices(`
        coalesce(sale.shipping_fee_payer,
                 CASE WHEN sale.fulfillment_method = 'DIRECT_MEETING' THEN 'none' ELSE 'customer' END)`),
      channels: await slices(`CASE WHEN ${IS_COUNTER} THEN 'counter' ELSE 'web' END`),
      sources: await slices(`coalesce(nullif(lower(trim(sale.utm_source)), ''), 'direct')`),
      cancelReasons: await slices(
        `coalesce(nullif(sale.cancel_reason, ''), 'other')`,
        `sale.status = 'CANCELLED' AND ${inPeriod('sale.created_at')}`,
      ),
      returnStatuses: await read<Slice>(RETURNS),
      confirmHours: bandsOf(
        CONFIRM_HOURS,
        await read<IBandRow>(bandsQuery(HOURS_TO_CONFIRM, CONFIRM_HOURS, CONFIRMED)),
      ),
      confirmHoursAverage: await average(HOURS_TO_CONFIRM, CONFIRMED),
      deliveryDays: bandsOf(DELIVERY_DAYS, await read<IBandRow>(bandsQuery(DAYS_TO_DELIVER, DELIVERY_DAYS, DELIVERED))),
      deliveryDaysAverage: await average(DAYS_TO_DELIVER, DELIVERED),
    };
  }
}
