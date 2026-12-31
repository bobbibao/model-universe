import type { IMigration } from '../migration.interface.js';

// Read-only views for the shop agent (ADR-0002). It reads ONLY these, as the role `ci_reader`; they are the
// contract with its `shop_db` adapter, so names, columns and types do not change without that adapter. No customer data
// (user ids, names, addresses, free text) appears in any view. Amounts are whole VND. Days and months are calendar days
// in Vietnam.

const TZ = `'Asia/Ho_Chi_Minh'`;

// Growth targets when the owner leaves them on `auto` (docs/AGENT.md section 6, decision Q5).
const AUTO_TARGET_UPLIFT = 1.1; // 110% of the reference revenue
const AUTO_AD_CAP_SHARE = 0.05; // 5% of the trailing monthly revenue ...
const AUTO_AD_CAP_MAX_VND = 10_000_000; // ... and at most 10,000,000 VND a month

// Name -> select, created in this order: a view may read the views above it. `varchar` columns that were enums are cast
// to `text`, the type the agent already gets.
const VIEWS: Readonly<Record<string, string>> = {
  // Sellable models only (no loose parts, not discontinued, not held back): what the agent may act on. `stocked_at` is the latest
  // stock arrival, else the product's creation: the start of "days in stock". Products may be uncategorized.
  stock_on_hand: `
    select p.sku, p.name, coalesce(c.name, 'Uncategorized') as category, p.stock as quantity,
           p.import_price_vnd as unit_cost_vnd, p.price_vnd as unit_price_vnd, p.sales_channel::text as sales_channel,
           coalesce(li.last_import_at, p.created_at) as stocked_at
    from products.product p
    left join categories.category c on c.id = p.category_id
    left join (
      select sii.product_id, max(si.created_at) as last_import_at
      from inventory.stock_import_item sii
      join inventory.stock_import si on si.id = sii.stock_import_id
      group by sii.product_id
    ) li on li.product_id = p.id
    where p.kind = 'model' and not p.is_archived and p.inventory_status = 'available'`,

  // Units sold per SKU over the last 30 days (orders not cancelled), for every product whatever its status.
  units_sold_30d: `
    select p.sku, sum(oi.quantity)::int as units
    from orders.order_item oi
    join orders."order" o on o.id = oi.order_id
    join products.product p on p.id = oi.product_id
    where o.status <> 'CANCELLED' and o.created_at >= now() - interval '30 days'
    group by p.sku`,

  // Received returns (goods back, condition known), one row per returned line, for every product.
  returns: `
    select rr.order_id, p.sku, ri.reason::text as reason, ri.condition::text as condition, ri.quantity,
           ri.refund_amount_vnd as refund_vnd, rr.received_at as returned_at
    from returns.return_item ri
    join returns.return_request rr on rr.id = ri.return_request_id
    join orders.order_item oi on oi.id = ri.order_item_id
    join products.product p on p.id = oi.product_id
    where rr.status = 'RECEIVED'`,

  // Sales made while an agent discount was running on the product (the "recovered value" KPI).
  clearance_sales: `
    select p.sku, o.created_at as sold_at, oi.unit_price_vnd * oi.quantity as revenue_vnd
    from orders.order_item oi
    join orders."order" o on o.id = oi.order_id
    join products.product p on p.id = oi.product_id
    where o.status <> 'CANCELLED'
      and exists (
        select 1 from pricing.product_discount d
        where d.product_id = oi.product_id
          and d.starts_at <= o.created_at
          and o.created_at < least(d.ends_at, d.revoked_at)
      )`,

  // Every model, sellable or not, with its effective price now (the highest running discount, as the storefront).
  catalog: `
    select p.sku, p.name, p.brand_name as brand, p.description, coalesce(c.slug, 'uncategorized') as category,
           coalesce(c.name, 'Uncategorized') as category_name, p.price_vnd, p.import_price_vnd as unit_cost_vnd,
           coalesce(round(p.price_vnd * (100 - d.percent)::numeric / 100)::int, p.price_vnd) as sale_price_vnd,
           coalesce(d.percent, 0) as discount_pct, p.stock as quantity, p.inventory_status::text as inventory_status,
           p.sales_channel::text as sales_channel, p.is_archived, p.created_at,
           (select max(si.created_at) from inventory.stock_import_item sii
              join inventory.stock_import si on si.id = sii.stock_import_id
             where sii.product_id = p.id) as last_received_at
    from products.product p
    left join categories.category c on c.id = p.category_id
    left join (
      select product_id, max(percent) as percent
      from pricing.product_discount
      where revoked_at is null and starts_at <= now() and ends_at > now()
      group by product_id
    ) d on d.product_id = p.id
    where p.kind = 'model'`,

  // One row per day with orders (cancelled orders excluded). Gross profit is at today's unit cost, net of coupons.
  sales_daily: `
    with valid_orders as (
      select o.id, (o.created_at at time zone ${TZ})::date as day, o.total_vnd, o.discount_vnd,
             (o.utm_source is not null or o.click_id is not null or cp.source = 'agent') as attributed
      from orders."order" o
      left join loyalty.coupon cp on cp.code = o.coupon_code
      where o.status <> 'CANCELLED'
    ), items as (
      select oi.order_id, sum(oi.quantity) as units,
             sum((oi.unit_price_vnd - p.import_price_vnd) * oi.quantity) as margin_vnd
      from orders.order_item oi
      join products.product p on p.id = oi.product_id
      group by oi.order_id
    )
    select o.day, count(*)::int as orders, coalesce(sum(i.units), 0)::int as units,
           sum(o.total_vnd)::bigint as revenue_vnd, sum(o.discount_vnd)::bigint as coupon_discount_vnd,
           sum(coalesce(i.margin_vnd, 0) - o.discount_vnd)::bigint as gross_profit_vnd,
           count(*) filter (where o.attributed)::int as attributed_orders
    from valid_orders o
    left join items i on i.order_id = o.id
    group by o.day`,

  // Units and revenue per SKU per day (cancelled orders excluded): velocity and SKU performance.
  sku_sales_daily: `
    select (o.created_at at time zone ${TZ})::date as day, p.sku, sum(oi.quantity)::int as units,
           sum(oi.unit_price_vnd * oi.quantity)::bigint as revenue_vnd
    from orders.order_item oi
    join orders."order" o on o.id = oi.order_id
    join products.product p on p.id = oi.product_id
    where o.status <> 'CANCELLED'
    group by 1, 2`,

  // Orders with where they came from (UTM, click id kind, coupon), without any customer data or the click id itself.
  orders_attributed: `
    select o.id as order_id, o.created_at as ordered_at, o.status::text as status, o.subtotal_vnd, o.discount_vnd,
           o.total_vnd, o.coupon_code, cp.source as coupon_source,
           coalesce(cp.campaign_ref, case when o.utm_campaign like 'ag-%' then o.utm_campaign end) as campaign_ref,
           o.utm_source, o.utm_medium, o.utm_campaign, o.utm_content, o.click_id_type, o.landing_path
    from orders."order" o
    left join loyalty.coupon cp on cp.code = o.coupon_code`,

  // Discounts and coupons, past, running and scheduled. `action_key` is the Idempotency-Key of the agent action that
  // created it (the agent's frequency and replace rules group discounts by it).
  promotions: `
    select 'discount' as kind, d.id::text as ref, p.sku, d.percent, d.starts_at, d.ends_at, d.revoked_at,
           case when d.agent_action_id is null then 'admin' else 'agent' end as source, d.campaign_ref,
           0 as min_order_vnd, null::int as usage_limit, null::int as usage_count,
           (d.revoked_at is null and d.starts_at <= now() and d.ends_at > now()) as active,
           a.idempotency_key as action_key
    from pricing.product_discount d
    join products.product p on p.id = d.product_id
    left join agent_gateway.agent_action a on a.id = d.agent_action_id
    union all
    select 'coupon', c.code, null, c.discount_percent, c.start_date, c.expiration_date, null, c.source,
           c.campaign_ref, c.min_order_vnd, c.usage_limit, c.usage_count,
           (c.is_active and c.start_date <= now() and c.expiration_date > now()
            and (c.usage_limit is null or c.usage_count < c.usage_limit)),
           a.idempotency_key
    from loyalty.coupon c
    left join agent_gateway.agent_action a on a.id = c.agent_action_id`,

  marketing_campaigns: `
    select ref, kind, objective, thread_id, status, starts_at, ends_at, budget_vnd, utm_campaign, created_at
    from marketing.marketing_campaign`,

  // The agent's ads as the shop holds them (status, budgets, dates); delivery is in ad_performance_daily.
  marketing_ads: `
    select ref, campaign_ref, platform, status, objective, daily_budget_vnd, total_budget_vnd, starts_at, ends_at,
           activated_at
    from marketing.ad_campaign`,

  marketing_posts: `
    select ref, campaign_ref, platform, status, scheduled_at, published_at
    from marketing.marketing_post`,

  // Server-side purchase events per platform (sent, or recorded by the fakes), for the bidding rule
  // (docs/AGENT.md section 6: Meta and TikTok 50 in 7 days, Google 30 in 30 days).
  conversion_stats: `
    select platform,
           count(*) filter (where created_at > now() - interval '7 days')::int as purchases_7d,
           count(*) filter (where created_at > now() - interval '30 days')::int as purchases_30d
    from marketing.conversion_event
    where status in ('sent', 'fake')
    group by platform`,

  ad_performance_daily: `
    select m.ad_ref, a.campaign_ref, m.platform, m.date, m.impressions, m.clicks, m.spend_vnd, m.conversions,
           m.conversion_value_vnd, a.status as ad_status, a.objective
    from marketing.ad_metric_daily m
    left join marketing.ad_campaign a on a.ref = m.ad_ref`,

  post_performance_daily: `
    select m.post_ref, mp.campaign_ref, m.date, m.impressions, m.reach, m.engagements, m.clicks, mp.published_at
    from marketing.post_metric_daily m
    left join marketing.marketing_post mp on mp.ref = m.post_ref`,

  // Paid-marketing budget per month; `remaining_vnd` is what new ads may still reserve.
  marketing_budget: `
    select period, cap_vnd, reserved_vnd, spent_vnd, cap_vnd - greatest(reserved_vnd, spent_vnd) as remaining_vnd
    from marketing.marketing_budget_period`,

  marketing_outcomes: `
    select thread_id, campaign_ref, capability, verdict, incremental_revenue_vnd, incremental_profit_vnd, spend_vnd,
           confidence, measured_at
    from marketing.marketing_outcome`,

  marketing_assets: `
    select a.id as asset_id, a.kind, a.url, a.title, p.sku, a.created_at
    from marketing.marketing_asset a
    left join products.product p on p.id = a.product_id`,

  // Competitor prices as observed (the freshest per URL is what counts); `watch` rows feed the site collector.
  market_competitor_prices: `
    select mc.name as competitor, mc.website as competitor_website, p.sku, mp.url, mp.watch, mp.source, mp.title,
           mp.price_vnd, mp.observed_at, mp.confidence
    from market.market_competitor_price mp
    join market.market_competitor mc on mc.id = mp.competitor_id
    left join products.product p on p.id = mp.our_product_id
    where mc.is_active`,

  market_competitor_campaigns: `
    select mc.name as competitor, cc.title, cc.category, cc.discount_pct, cc.starts_at, cc.ends_at, cc.url, cc.source,
           cc.observed_at
    from market.market_competitor_campaign cc
    join market.market_competitor mc on mc.id = cc.competitor_id
    where mc.is_active`,

  market_trends: `
    select keyword, geo, date, interest, source from market.market_trend_point`,

  market_events: `
    select code, name, starts_on, ends_on, lead_days, categories from market.market_event`,

  market_sources: `
    select name, status, detail, last_run_at, last_success_at from market.market_source`,

  // The agent's business controls, all non-secret; not who changed them.
  agent_settings: `
    select key, value, version, updated_at
    from agent_gateway.agent_setting
    where key in ('growth.enabled', 'growth.goal', 'growth.caps', 'autonomy', 'brand.approved',
                  'approvals.high.two_person', 'market.trend_keywords')`,

  // This month's revenue target and paid-marketing cap: the owner's numbers, or the automatic ones. The reference is
  // the same month last year once there are 12 complete months of history, else the average of the last (up to) 3
  // complete months; with no history the target is empty and the cap 0.
  growth_targets: `
    with monthly as (
      select date_trunc('month', day)::date as month, sum(revenue_vnd) as revenue_vnd
      from analytics.sales_daily
      group by 1
    ), now_month as (
      select date_trunc('month', now() at time zone ${TZ})::date as month
    ), complete as (
      select m.* from monthly m, now_month n where m.month < n.month
    ), reference as (
      select
        (select count(*) from complete) as complete_months,
        (select round(avg(revenue_vnd)) from complete c, now_month n
          where c.month >= n.month - interval '3 months') as trailing_vnd,
        (select revenue_vnd from complete c, now_month n where c.month = n.month - interval '12 months') as last_year_vnd
    ), settings as (
      select (select value from agent_gateway.agent_setting where key = 'growth.goal') as goal,
             (select value from agent_gateway.agent_setting where key = 'growth.caps') as caps
    )
    select n.month,
           r.trailing_vnd::bigint as trailing_monthly_revenue_vnd,
           case
             when jsonb_typeof(s.goal -> 'revenue_target_vnd') = 'number' then (s.goal ->> 'revenue_target_vnd')::bigint
             when r.complete_months >= 12 and r.last_year_vnd is not null
               then round(r.last_year_vnd * ${AUTO_TARGET_UPLIFT})::bigint
             when r.trailing_vnd is not null then round(r.trailing_vnd * ${AUTO_TARGET_UPLIFT})::bigint
           end as revenue_target_vnd,
           case
             when jsonb_typeof(s.goal -> 'revenue_target_vnd') = 'number' then 'owner'
             when r.complete_months >= 12 and r.last_year_vnd is not null then 'auto_last_year'
             when r.trailing_vnd is not null then 'auto_trailing_3m'
             else 'none'
           end as revenue_target_source,
           case
             when jsonb_typeof(s.caps -> 'monthly_ad_cap_vnd') = 'number' then (s.caps ->> 'monthly_ad_cap_vnd')::bigint
             else least(${AUTO_AD_CAP_MAX_VND}, round(coalesce(r.trailing_vnd, 0) * ${AUTO_AD_CAP_SHARE}))::bigint
           end as monthly_ad_cap_vnd,
           case
             when jsonb_typeof(s.caps -> 'monthly_ad_cap_vnd') = 'number' then 'owner'
             when r.trailing_vnd is not null then 'auto'
             else 'none'
           end as monthly_ad_cap_source
    from now_month n, reference r, settings s`,
};

// One bank reference is one movement of real money, whichever module recorded it. This view is how `payments` checks
// all ledgers at once; each module still writes only its own. A new ledger joins the view in its own migration.
const RECORDED_TRANSFER = `
create or replace view payments.recorded_transfer as
  select order_id, kind::text as kind, amount_vnd::bigint as amount_vnd, external_reference::text as external_reference
    from payments.order_prepayment
  union all
  select order_id, 'collection', amount_vnd, external_reference from payments.order_receipt
  union all
  select null, 'other', merchandise_vnd + shipping_vnd + tax_vnd, external_reference from payments.order_refund
  union all
  -- A forfeited deposit moves no money; its reference is not a bank's.
  select null, 'other', amount_vnd, external_reference from reservations.reservation_payment where kind <> 'forfeit'
  union all
  select null, 'other', amount_vnd, external_reference from trade_in.buyback_payout
  union all
  select null, 'other', amount_vnd, external_reference from trade_in.pawn_payment
  union all
  select null, 'other', amount_vnd, external_reference from trade_in.pawn_disposal_entry
    where external_reference is not null
  union all
  select null, 'other', amount_vnd, external_reference from marketplace.partner_guarantee_payment
  union all
  -- An entry made of the payment of another module names the same transfer; one that was taken back is free again.
  select null, 'other', amount_vnd, bank_reference from finance.finance_expense entry
    where bank_reference is not null and source_type is null and reverses_id is null
      and not exists (select 1 from finance.finance_expense taken where taken.reverses_id = entry.id);
`;

export const up: IMigration['up'] = async ({ sequelize, transaction }) => {
  await sequelize.query(RECORDED_TRANSFER, { transaction });
  for (const [name, select] of Object.entries(VIEWS)) {
    await sequelize.query(`create or replace view analytics.${name} as ${select}`, { transaction });
  }
  // The views read the tables with their owner's rights, so the role needs nothing else. Whoever runs the database
  // creates it with its password (infra/sql/ci_reader.sql); that script gives the same rights when it runs later.
  await sequelize.query(
    `do $$
     begin
       if exists (select from pg_roles where rolname = 'ci_reader') then
         grant usage on schema analytics to ci_reader;
         grant select on all tables in schema analytics to ci_reader;
         alter default privileges in schema analytics grant select on tables to ci_reader;
       end if;
     end $$`,
    { transaction },
  );
};
