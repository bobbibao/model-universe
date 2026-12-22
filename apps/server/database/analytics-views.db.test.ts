import { QueryTypes, Sequelize } from 'sequelize';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { createMigrator } from './migrator.js';

/** The contract with the agent service, taken from the views of the old shop: names, order and types of the columns. */
const COLUMNS: Readonly<Record<string, string>> = {
  ad_performance_daily: `
    ad_ref varchar(255), campaign_ref varchar(255), platform varchar(255), date date, impressions integer,
    clicks integer, spend_vnd integer, conversions integer, conversion_value_vnd integer, ad_status varchar(255),
    objective varchar(255)`,
  agent_settings: 'key varchar(255), value jsonb, version integer, updated_at timestamptz',
  catalog: `
    sku varchar(255), name varchar(255), brand varchar(255), description text, category varchar,
    category_name varchar, price_vnd integer, unit_cost_vnd integer, sale_price_vnd integer,
    discount_pct double precision, quantity integer, inventory_status text, sales_channel text, is_archived boolean,
    created_at timestamptz, last_received_at timestamptz`,
  clearance_sales: 'sku varchar(255), sold_at timestamptz, revenue_vnd integer',
  conversion_stats: 'platform varchar(255), purchases_7d integer, purchases_30d integer',
  growth_targets: `
    month date, trailing_monthly_revenue_vnd bigint, revenue_target_vnd bigint, revenue_target_source text,
    monthly_ad_cap_vnd bigint, monthly_ad_cap_source text`,
  market_competitor_campaigns: `
    competitor varchar(255), title varchar(200), category varchar(255), discount_pct double precision,
    starts_at timestamptz, ends_at timestamptz, url varchar(255), source varchar(255), observed_at timestamptz`,
  market_competitor_prices: `
    competitor varchar(255), competitor_website varchar(255), sku varchar(255), url varchar(255), watch boolean,
    source varchar(255), title varchar(200), price_vnd integer, observed_at timestamptz, confidence double precision`,
  market_events: `
    code varchar(255), name varchar(255), starts_on date, ends_on date, lead_days integer, categories jsonb`,
  market_sources: `
    name varchar(255), status varchar(255), detail text, last_run_at timestamptz, last_success_at timestamptz`,
  market_trends: 'keyword varchar(255), geo varchar(2), date date, interest integer, source varchar(255)',
  marketing_ads: `
    ref varchar(255), campaign_ref varchar(255), platform varchar(255), status varchar(255), objective varchar(255),
    daily_budget_vnd integer, total_budget_vnd integer, starts_at timestamptz, ends_at timestamptz,
    activated_at timestamptz`,
  marketing_assets: `
    asset_id integer, kind varchar(255), url varchar(255), title varchar(255), sku varchar(255),
    created_at timestamptz`,
  marketing_budget: `
    period varchar(7), cap_vnd integer, reserved_vnd integer, spent_vnd integer, remaining_vnd integer`,
  marketing_campaigns: `
    ref varchar(255), kind varchar(255), objective varchar(255), thread_id varchar(255), status varchar(255),
    starts_at timestamptz, ends_at timestamptz, budget_vnd integer, utm_campaign varchar(255), created_at timestamptz`,
  marketing_outcomes: `
    thread_id varchar(255), campaign_ref varchar(255), capability varchar(255), verdict varchar(255),
    incremental_revenue_vnd integer, incremental_profit_vnd integer, spend_vnd integer, confidence double precision,
    measured_at timestamptz`,
  marketing_posts: `
    ref varchar(255), campaign_ref varchar(255), platform varchar(255), status varchar(255), scheduled_at timestamptz,
    published_at timestamptz`,
  orders_attributed: `
    order_id integer, ordered_at timestamptz, status text, subtotal_vnd integer, discount_vnd integer,
    total_vnd integer, coupon_code varchar(255), coupon_source varchar(255), campaign_ref varchar,
    utm_source varchar(255), utm_medium varchar(255), utm_campaign varchar(255), utm_content varchar(255),
    click_id_type varchar(255), landing_path varchar(255)`,
  post_performance_daily: `
    post_ref varchar(255), campaign_ref varchar(255), date date, impressions integer, reach integer,
    engagements integer, clicks integer, published_at timestamptz`,
  promotions: `
    kind text, ref text, sku varchar, percent double precision, starts_at timestamptz, ends_at timestamptz,
    revoked_at timestamptz, source text, campaign_ref varchar(255), min_order_vnd integer, usage_limit integer,
    usage_count integer, active boolean, action_key varchar(255)`,
  returns: `
    order_id integer, sku varchar(255), reason text, condition text, quantity integer, refund_vnd integer,
    returned_at timestamptz`,
  sales_daily: `
    day date, orders integer, units integer, revenue_vnd bigint, coupon_discount_vnd bigint, gross_profit_vnd bigint,
    attributed_orders integer`,
  sku_sales_daily: 'day date, sku varchar(255), units integer, revenue_vnd bigint',
  stock_on_hand: `
    sku varchar(255), name varchar(255), category varchar, quantity integer, unit_cost_vnd integer,
    unit_price_vnd integer, sales_channel text, stocked_at timestamptz`,
  units_sold_30d: 'sku varchar(255), units integer',
};

const DATABASE = 'analytics_views_test';
let admin: Sequelize;
let sequelize: Sequelize;

const select = <T extends object>(sql: string) => sequelize.query<T>(sql, { type: QueryTypes.SELECT });

// The global setup migrates without the role. This database is migrated with it, away from the tests that run beside.
beforeAll(async () => {
  admin = new Sequelize(inject('databaseUrl'), { logging: false });
  await admin.query('create role ci_reader');
  await admin.query(`create database ${DATABASE}`);
  const url = new URL(inject('databaseUrl'));
  url.pathname = DATABASE;
  sequelize = new Sequelize(url.href, { logging: false });
  await createMigrator(sequelize).up();
});
afterAll(async () => {
  await sequelize.close();
  await admin.close();
});

it('keeps the views, their columns and their types', async () => {
  const views = await select<{ view: string; columns: string }>(`
    select c.relname as view, string_agg(a.attname || ' ' || replace(replace(format_type(a.atttypid, a.atttypmod),
             'character varying', 'varchar'), 'timestamp with time zone', 'timestamptz'), ', ' order by a.attnum) as columns
    from pg_class c join pg_attribute a on a.attrelid = c.oid and a.attnum > 0
    where c.relnamespace = 'analytics'::regnamespace
    group by c.relname`);
  expect(Object.fromEntries(views.map(({ view, columns }) => [view, columns]))).toEqual(
    Object.fromEntries(Object.entries(COLUMNS).map(([view, columns]) => [view, columns.trim().replace(/\s+/g, ' ')])),
  );
});

describe('ci_reader', () => {
  it.each(Object.keys(COLUMNS))('reads analytics.%s', async (view) => {
    const read = sequelize.transaction(async (transaction) => {
      await sequelize.query('set local role ci_reader', { transaction });
      await sequelize.query(`select * from analytics.${view}`, { transaction });
    });
    await expect(read).resolves.toBeUndefined();
  });

  it('may do nothing else', async () => {
    const rights = await select<{ name: string }>(`
      select c.oid::regclass::text || ' ' || p."right" as name
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace and n.nspname !~ '^(pg_|information_schema$)'
      cross join unnest(array['select', 'insert', 'update', 'delete', 'truncate', 'references', 'trigger']) as p("right")
      where c.relkind in ('r', 'p', 'v', 'm', 'f') and has_table_privilege('ci_reader', c.oid, p."right")`);
    expect(rights.map(({ name }) => name).sort()).toEqual(
      Object.keys(COLUMNS)
        .map((view) => `analytics.${view} select`)
        .sort(),
    );
    const schemas = await select<{ name: string }>(`
      select nspname as name from pg_namespace
      where nspname !~ '^(pg_|information_schema$)' and has_schema_privilege('ci_reader', oid, 'usage')`);
    // Every role may use `public`, which holds only the log of the migrations and the extensions.
    expect(schemas.map(({ name }) => name).sort()).toEqual(['analytics', 'public']);
  });
});
