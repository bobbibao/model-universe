import { QueryTypes, Sequelize } from 'sequelize';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createDatabase } from '#test/support/test-environment.js';

/** The tables of the business modules, by the schema of the module that owns them. */
const TABLES_BY_SCHEMA: Readonly<Record<string, string>> = {
  products: `
    product product_image product_source model_family condition_node condition_usage product_condition_type
    catalog_intake listing_qc_review`,
  categories: 'category',
  pricing: 'product_price_approval product_cost_profile product_discount',
  media: 'media_object',
  inventory: 'stock_import stock_import_item supplier stock_movement stock_adjustment stock_transfer',
  checkout: 'checkout_session',
  orders: 'order order_item',
  gifts: 'gift',
  payments: 'payment_link order_prepayment order_receipt order_refund payment_source',
  refunds: 'money_operation',
  reservations: 'reservation reservation_event reservation_payment',
  returns: 'return_request return_item return_event',
  shipping: `
    order_shipment order_shipment_event order_package_plan shipping_carton shipment_print_batch
    sop_checklist_item`,
  identity: 'user email_verification customer_address consent_log session',
  loyalty: `
    loyalty_ledger loyalty_claim loyalty_gift loyalty_redemption coupon voucher_claim sale_campaign
    promotion_audit promotion_reconciliation wheel_prize`,
  engagement: 'review wishlist_item restock_subscription recommendation_event contact_message',
  trade_in: 'buyback_request buyback_event buyback_payout pawn_contract pawn_event pawn_payment pawn_disposal_entry',
  marketplace: `
    partner_profile partner_event partner_media partner_listing_event partner_guarantee
    partner_guarantee_payment`,
  marketing: `
    marketing_campaign marketing_post marketing_asset marketing_outcome marketing_budget_period
    marketing_budget_entry ad_campaign ad_metric_daily post_metric_daily conversion_event
    admin_marketing_draft`,
  market: `
    market_source market_competitor market_competitor_price market_competitor_campaign market_event
    market_trend_point`,
  agent_gateway: 'agent_action agent_approval agent_setting agent_setting_audit agent_task',
  finance: 'finance_cost_type finance_expense finance_order_review finance_config_audit',
  policies: 'commerce_policy commerce_evidence',
  notifications: 'notification_delivery commerce_notification admin_notification admin_alert',
  settings: 'config',
};

const LEDGER = 'Commerce ledger entries are append-only';
const FINANCE = 'Finance history is append-only; post a reversal or a new revision.';
const APPEND_ONLY: readonly (readonly [table: string, message: string])[] = [
  ['buyback_event', LEDGER],
  ['buyback_payout', LEDGER],
  ['commerce_policy', LEDGER],
  ['finance_config_audit', FINANCE],
  ['finance_expense', FINANCE],
  ['finance_order_review', FINANCE],
  ['loyalty_ledger', LEDGER],
  ['order_prepayment', 'payments.order_prepayment is append-only'],
  ['order_receipt', 'payments.order_receipt is append-only'],
  ['order_refund', LEDGER],
  ['order_shipment_event', LEDGER],
  ['partner_event', LEDGER],
  ['partner_guarantee', LEDGER],
  ['partner_guarantee_payment', LEDGER],
  ['partner_listing_event', LEDGER],
  ['partner_media', LEDGER],
  ['pawn_disposal_entry', LEDGER],
  ['pawn_event', LEDGER],
  ['pawn_payment', LEDGER],
  ['payment_source', 'payments.payment_source is append-only'],
  ['promotion_audit', LEDGER],
  ['reservation_event', LEDGER],
  ['reservation_payment', LEDGER],
  ['return_event', LEDGER],
  ['stock_movement', 'inventory.stock_movement is append-only'],
  ['stock_adjustment', 'inventory.stock_adjustment is append-only'],
  ['stock_transfer', 'inventory.stock_transfer is append-only'],
];

/** One row per table: every number is this id, so each reference finds the row of the table it points at. */
const ID = 1000;
const VALUE_OF_TYPE: Readonly<Record<string, string>> = {
  'character varying': `'x'`,
  text: `'x'`,
  jsonb: `'{}'`,
  boolean: 'false',
  uuid: 'gen_random_uuid()',
  date: 'now()',
  'timestamp with time zone': 'now()',
};
/** Where a check asks for more than a value of the right type. */
const CHECKED_VALUES: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  email_verification: { purpose: `'REGISTER'` },
  order_prepayment: { kind: `'receipt'` },
  partner_guarantee_payment: { kind: `'receipt'` },
  pawn_disposal_entry: { kind: `'repayment'`, external_reference: `'x'` },
  pawn_payment: { kind: `'disbursement'`, interest_vnd: '0' },
  payment_link: { payable_type: `'order'` },
  payment_source: { verified_by: `'payos_api'` },
  product_source: { image_status: `'verified'` },
  return_item: { reason: `'other'` },
  session: { audience: `'shop'` },
  stock_adjustment: { stock_before: '0' },
  stock_import: { source: `'purchase'` },
};

const SCHEMA_OF = new Map(
  Object.entries(TABLES_BY_SCHEMA).flatMap(([schema, tables]) =>
    tables
      .trim()
      .split(/\s+/)
      .map((table): [string, string] => [table, schema]),
  ),
);
const TABLES = [...SCHEMA_OF.keys()];
const nameOf = (table: string): string => `${SCHEMA_OF.get(table)!}."${table}"`;

let sequelize: Sequelize;

const run = (sql: string) => sequelize.query(sql);

const insertOneRowPerTable = async () => {
  const required = await sequelize.query<{ table: string; column: string; type: string }>(
    `select table_name as "table", column_name as "column", data_type as "type" from information_schema.columns
     where is_nullable = 'NO' and column_default is null`,
    { type: QueryTypes.SELECT },
  );
  const references = await sequelize.query<{ table: string; parent: string }>(
    `select child.relname as "table", parent.relname as "parent" from pg_constraint
     join pg_class child on child.oid = conrelid join pg_class parent on parent.oid = confrelid
     join pg_attribute on attrelid = conrelid and attnum = conkey[1] and attnotnull where contype = 'f'`,
    { type: QueryTypes.SELECT },
  );
  const inserted = new Set<string>();
  const insert = async (table: string) => {
    if (inserted.has(table)) return;
    inserted.add(table);
    for (const reference of references) if (reference.table === table) await insert(reference.parent);
    const columns = required
      .filter((column) => column.table === table)
      .map(({ column, type }) => [column, VALUE_OF_TYPE[type] ?? String(ID)]);
    const row: Record<string, string> = { ...Object.fromEntries(columns), ...CHECKED_VALUES[table] };
    await run(`insert into ${nameOf(table)} (${Object.keys(row).join()}) values (${Object.values(row).join()})`);
  };
  for (const table of TABLES) await insert(table);
};

beforeAll(async () => {
  sequelize = new Sequelize(await createDatabase(), { logging: false });
  // The only table that a migration fills.
  await run('delete from loyalty.wheel_prize');
  await insertOneRowPerTable();
});
afterAll(() => sequelize.close());

it('has every table in the schema of its module', async () => {
  const tables = await sequelize.query<{ name: string }>(
    `select format('%s."%s"', schemaname, tablename) as name from pg_tables`,
    { type: QueryTypes.SELECT },
  );
  expect(tables.map(({ name }) => name)).toEqual(expect.arrayContaining(TABLES.map(nameOf)));
});

it('numbers new rows itself and accepts explicit ids', async () => {
  const identities = await sequelize.query<{ schema: string; table: string }>(
    `select table_schema as "schema", table_name as "table" from information_schema.columns where is_identity = 'YES'`,
    { type: QueryTypes.SELECT },
  );
  const numbered = identities.filter(({ table }) => TABLES.includes(table));
  // `agent_setting` and `market_source` have a text key.
  expect(numbered).toHaveLength(TABLES.length - 2);
  for (const { schema, table } of numbered) {
    const rows = await sequelize.query(`select id from ${schema}."${table}"`, { type: QueryTypes.SELECT });
    expect(rows, table).toEqual([{ id: ID }]);
  }
});

describe('append-only tables', () => {
  it.each(APPEND_ONLY)('%s rejects a change and a removal', async (table, message) => {
    await expect(run(`update ${nameOf(table)} set created_at = created_at`)).rejects.toThrow(message);
    await expect(run(`delete from ${nameOf(table)}`)).rejects.toThrow(message);
  });
});

describe('money operations', () => {
  it.each([
    `purpose = 'other'`,
    'entity_id = 1',
    'amount_vnd = 1',
    `requested_by_user_id = null`,
    `request_key = 'other'`,
    `request_digest = 'other'`,
    `details = '{"account": {"bin": "970436"}}'`,
    `details = '{"accountHash": "other"}'`,
    `details = '{"reason": "other"}'`,
  ])('refuses to change the refund terms: %s', async (change) => {
    await expect(run(`update refunds.money_operation set ${change}`)).rejects.toThrow('Refund terms are immutable');
  });

  it('lets an operation move on: approval, payout and other details', async () => {
    await run(
      `update refunds.money_operation set status = 'approved', approved_by_user_id = ${String(ID)}, version = 1`,
    );
    await run(
      `update refunds.money_operation set status = 'completed', completed_at = now(), provider_reference = 'FT1',
       provider_event_key = 'event-1', details = details || '{"payoutId": "1"}'`,
    );
    const [operation] = await sequelize.query(`select status, details from refunds.money_operation`, {
      type: QueryTypes.SELECT,
    });
    expect(operation).toEqual({ status: 'completed', details: { payoutId: '1' } });
  });

  it('refuses to remove an operation', async () => {
    await expect(run('delete from refunds.money_operation')).rejects.toThrow('Refund records are append-only');
  });
});

describe('issued member rewards', () => {
  const insertCoupon = (code: string, source: string) =>
    run(
      `insert into loyalty.coupon (code, source, title, discount_percent, start_date, expiration_date, created_at,
         updated_at) values ('${code}', '${source}', 'x', 0, now(), now(), now(), now())`,
    );
  beforeAll(async () => {
    await insertCoupon('REWARD', 'loyalty');
    await insertCoupon('ADMIN', 'admin');
  });

  const TERMS = [
    `code = 'OTHER'`,
    `owner_user_id = ${String(ID)}`,
    'discount_percent = 1',
    'fixed_amount_vnd = 1',
    'max_discount_vnd = 1',
    'min_order_vnd = 1',
    `start_date = '2020-01-01'`,
    `expiration_date = '2020-01-01'`,
    'usage_limit = 1',
    `policy_snapshot = '{}'`,
    'is_active = false',
    `source = 'admin'`,
  ];

  it.each(TERMS)('refuses to change the reward terms: %s', async (change) => {
    await expect(run(`update loyalty.coupon set ${change} where code = 'REWARD'`)).rejects.toThrow(
      'Issued member reward terms are immutable',
    );
  });

  it('lets a reward be reserved and used, and refuses to remove it', async () => {
    await run(
      `update loyalty.coupon set usage_count = 1, used_at = now(), reserved_order_id = ${String(ID)} where code = 'REWARD'`,
    );
    await expect(run(`delete from loyalty.coupon where code = 'REWARD'`)).rejects.toThrow(
      'Issued member rewards cannot be deleted',
    );
  });

  it('leaves the coupons of the shop free to change and to remove', async () => {
    await run(`update loyalty.coupon set ${TERMS.join()} where code = 'ADMIN'`);
    await run(`delete from loyalty.coupon where code = 'OTHER'`);
    expect(
      await sequelize.query(`select code from loyalty.coupon where code <> 'x'`, { type: QueryTypes.SELECT }),
    ).toEqual([{ code: 'REWARD' }]);
  });
});
