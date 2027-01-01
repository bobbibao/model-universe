import { memberTier } from '@mu/domain';
import { Injectable } from '@nestjs/common';
import type { IPeriod } from '#common/domain/period.js';
import { periodBefore } from './business-report.js';
import { count, inPeriod, LIVE, NET, PLACED, sumVnd, VISITS } from './placed-orders.sql.js';
import { SnapshotReader } from './snapshot.reader.js';
import { segmentOf } from './statistics.js';
import type { CustomerStatisticsDto } from '../dto/statistics.dto.js';

type Customer = CustomerStatisticsDto['customers'][number];
type Abandoned = CustomerStatisticsDto['checkouts']['abandoned'][number];
interface ICustomerRow extends Omit<
  Customer,
  'joinedAt' | 'firstOrderAt' | 'lastOrderAt' | 'lastSeenAt' | 'segment' | 'tier' | 'signup'
> {
  readonly joinedAt: Date;
  readonly firstOrderAt: Date | null;
  readonly lastOrderAt: Date | null;
  readonly lastSeenAt: Date | null;
  readonly hasGoogle: boolean;
}

const MAX_CUSTOMERS = 2000;
const MAX_COHORTS = 12;
const MAX_PROVINCES = 8;
const INTERESTS = 3;

const NAME = `coalesce(nullif(trim(concat(customer.last_name, ' ', customer.first_name)), ''), customer.email)`;
/** "Thành phố Hồ Chí Minh" and "Hồ Chí Minh" are one. */
const province = (value: string) =>
  `nullif(regexp_replace(trim(${value}), '^(Thành phố|TP\\.?|Tỉnh)\\s+', '', 'i'), '')`;
const sinceStart = (condition: string) => `${condition} AND created_at >= :startsAt`;

// Every account with all it did until the end of the period; the figures of the period alone say so in their name.
const CUSTOMERS = `
  WITH bought AS (
    SELECT sale.user_id, ${count(LIVE)} AS orders, ${count(`sale.status = 'CANCELLED'`)} AS cancelled,
           ${sumVnd(NET, LIVE)} AS spent, min(sale.created_at) FILTER (WHERE ${LIVE}) AS first_at,
           max(sale.created_at) FILTER (WHERE ${LIVE}) AS last_at, ${count(PLACED)} AS period_orders,
           ${sumVnd(NET, PLACED)} AS period_spent,
           (array_agg(${province('sale.city')} ORDER BY sale.created_at DESC)
              FILTER (WHERE ${LIVE} AND trim(sale.city) <> ''))[1] AS province,
           (array_agg(CASE WHEN sale.direct_sale IS NOT NULL THEN 'counter'
                           ELSE coalesce(nullif(lower(trim(sale.utm_source)), ''), 'direct') END ORDER BY sale.created_at)
              FILTER (WHERE ${LIVE}))[1] AS first_source
      FROM orders."order" sale WHERE sale.created_at < :endsAt GROUP BY sale.user_id),
  seen AS (
    SELECT user_id, (count(DISTINCT session_key) FILTER (WHERE ${sinceStart(VISITS)}))::integer AS visits,
           ${count(sinceStart(`event_type = 'product_view'`))} AS views,
           ${count(sinceStart(`event_type = 'add_to_cart'`))} AS carts,
           ${count(sinceStart(`event_type = 'search'`))} AS searches, max(created_at) AS last_seen
      FROM engagement.recommendation_event WHERE user_id IS NOT NULL AND created_at < :endsAt GROUP BY user_id),
  liked AS (
    SELECT event.user_id, product.name,
           row_number() OVER (PARTITION BY event.user_id ORDER BY count(*) DESC, product.name) AS place
      FROM engagement.recommendation_event event JOIN products.product product ON product.id = event.product_id
     WHERE event.user_id IS NOT NULL AND event.event_type IN ('product_view', 'add_to_cart', 'wishlist_add')
       AND ${inPeriod('event.created_at')}
     GROUP BY event.user_id, product.name),
  points AS (
    SELECT user_id, sum(balance_delta) AS balance, sum(lifetime_delta) AS lifetime
      FROM loyalty.loyalty_ledger WHERE created_at < :endsAt GROUP BY user_id)
  SELECT customer.id AS "userId", ${NAME} AS name, customer.email, nullif(trim(customer.phone), '') AS phone,
         CASE WHEN customer.gender IN ('M', 'F') THEN customer.gender END AS gender,
         customer.created_at AS "joinedAt", customer.google_subject IS NOT NULL AS "hasGoogle",
         greatest(coalesce(points.balance, 0), 0)::integer AS "pointsAvailable",
         greatest(coalesce(points.lifetime, 0), 0)::integer AS "pointsLifetime",
         coalesce(bought.orders, 0) AS orders, coalesce(bought.cancelled, 0) AS "cancelledOrders",
         coalesce(bought.spent, 0) AS "spentVnd", bought.first_at AS "firstOrderAt", bought.last_at AS "lastOrderAt",
         coalesce(bought.period_orders, 0) AS "periodOrders", coalesce(bought.period_spent, 0) AS "periodSpentVnd",
         coalesce(bought.province,
                  (SELECT ${province(`address.delivery ->> 'provinceName'`)} FROM identity.customer_address address
                    WHERE address.user_id = customer.id ORDER BY address.updated_at DESC LIMIT 1)) AS province,
         bought.first_source AS "firstSource",
         coalesce(seen.visits, 0) AS visits, coalesce(seen.views, 0) AS "productViews",
         coalesce(seen.carts, 0) AS "cartAdds", coalesce(seen.searches, 0) AS searches, seen.last_seen AS "lastSeenAt",
         ARRAY(SELECT name FROM liked WHERE user_id = customer.id AND place <= ${INTERESTS} ORDER BY place) AS interests,
         (SELECT count(*)::integer FROM engagement.wishlist_item
           WHERE user_id = customer.id AND created_at < :endsAt) AS wishes,
         (SELECT count(*)::integer FROM engagement.restock_subscription
           WHERE user_id = customer.id AND active) AS "restockAlerts",
         (SELECT count(*)::integer FROM engagement.review
           WHERE user_id = customer.id AND created_at < :endsAt) AS reviews,
         (SELECT count(*)::integer FROM returns.return_request
           WHERE user_id = customer.id AND created_at < :endsAt) AS returns
    FROM identity."user" customer
    LEFT JOIN bought ON bought.user_id = customer.id
    LEFT JOIN seen ON seen.user_id = customer.id
    LEFT JOIN points ON points.user_id = customer.id
   WHERE customer.role = 'USER' AND customer.created_at < :endsAt
   ORDER BY greatest(bought.last_at, seen.last_seen, customer.created_at) DESC, customer.id DESC
   LIMIT ${MAX_CUSTOMERS}`;

const COHORTS = `
  SELECT to_char(customer.created_at AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM') AS month, ${count()} AS accounts,
         ${count('bought.orders > 0')} AS buyers, ${count('bought.orders > 1')} AS "repeatBuyers",
         ${sumVnd('bought.spent')} AS "spentVnd"
    FROM identity."user" customer
    LEFT JOIN (SELECT sale.user_id, count(*) AS orders, sum(${NET}) AS spent FROM orders."order" sale
                WHERE ${LIVE} AND sale.created_at < :endsAt GROUP BY sale.user_id) bought ON bought.user_id = customer.id
   WHERE customer.role = 'USER' AND customer.created_at < :endsAt
   GROUP BY month ORDER BY month DESC LIMIT ${MAX_COHORTS}`;

const POINTS = `
  SELECT coalesce(sum(lifetime_delta) FILTER (WHERE lifetime_delta > 0), 0)::integer AS earned,
         coalesce(sum(used_delta) FILTER (WHERE used_delta > 0), 0)::integer AS used
    FROM loyalty.loyalty_ledger WHERE ${inPeriod('created_at')}`;

const PROVINCES = `
  SELECT ${province('sale.city')} AS name, ${count()} AS orders, ${sumVnd(NET)} AS "netSalesVnd"
    FROM orders."order" sale WHERE ${PLACED} GROUP BY 1 ORDER BY orders DESC, name LIMIT ${MAX_PROVINCES}`;

const CHECKOUTS = `
  SELECT count(DISTINCT user_id)::integer AS started,
         (count(DISTINCT user_id) FILTER (WHERE status = 'COMPLETED'))::integer AS completed
    FROM checkout.checkout_session WHERE ${inPeriod('created_at')}`;
const ABANDONED = `
  SELECT * FROM (
    SELECT DISTINCT ON (started.user_id) started.user_id AS "userId", ${NAME} AS name, started.total_vnd AS "totalVnd",
           started.created_at AS "createdAt",
           ARRAY(SELECT product.name FROM jsonb_array_elements(started.payload -> 'items') item
                   JOIN products.product product ON product.id = (item ->> 'productId')::integer) AS items
      FROM checkout.checkout_session started JOIN identity."user" customer ON customer.id = started.user_id
     WHERE started.status IN ('EXPIRED', 'CANCELLED') AND ${inPeriod('started.created_at')}
       AND NOT EXISTS (SELECT 1 FROM orders."order" later
                        WHERE later.user_id = started.user_id AND later.created_at >= started.created_at)
     ORDER BY started.user_id, started.created_at DESC) latest
   ORDER BY "createdAt" DESC`;

/** Who the customers are, how they came and who may leave. Personal data: only for an admin. */
@Injectable()
export class CustomerStatisticsReport {
  constructor(private readonly snapshots: SnapshotReader) {}

  of(period: IPeriod): Promise<CustomerStatisticsDto> {
    const before = periodBefore(period);
    return this.snapshots.run(period, async (read) => {
      const [points] = await read<CustomerStatisticsDto['points']>(POINTS);
      const [checkouts] = await read<{ started: number; completed: number }>(CHECKOUTS);
      if (!points || !checkouts) throw new Error('The report has no totals.');
      const abandoned = await read<Omit<Abandoned, 'createdAt'> & { createdAt: Date }>(ABANDONED);
      return {
        ...{ from: period.from, to: period.to, previousFrom: before.from, previousTo: before.to },
        customers: (await read<ICustomerRow>(CUSTOMERS)).map((row) => toCustomer(row, period)),
        cohorts: await read<CustomerStatisticsDto['cohorts'][number]>(COHORTS),
        points,
        provinces: await read<CustomerStatisticsDto['provinces'][number]>(PROVINCES),
        checkouts: {
          ...checkouts,
          abandoned: abandoned.map((row) => ({ ...row, createdAt: row.createdAt.toISOString() })),
        },
      };
    });
  }
}

const toCustomer = ({ hasGoogle, ...row }: ICustomerRow, period: IPeriod): Customer => ({
  ...row,
  signup: hasGoogle ? 'google' : 'email',
  segment: segmentOf(row, period),
  tier: memberTier(row.pointsLifetime).name,
  joinedAt: row.joinedAt.toISOString(),
  firstOrderAt: row.firstOrderAt?.toISOString() ?? null,
  lastOrderAt: row.lastOrderAt?.toISOString() ?? null,
  lastSeenAt: row.lastSeenAt?.toISOString() ?? null,
});
