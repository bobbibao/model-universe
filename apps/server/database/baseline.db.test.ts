import { QueryTypes, Sequelize } from 'sequelize';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { MAPPED_TABLES, schemaOf } from './load/mapping.js';
import { createMigrator } from './migrator.js';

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
  ['order_prepayment', LEDGER],
  ['order_receipt', LEDGER],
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
  ['payment_source', 'Payment sources are append-only'],
  ['promotion_audit', LEDGER],
  ['reservation_event', LEDGER],
  ['reservation_payment', LEDGER],
  ['return_event', LEDGER],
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
  payment_source: { verified_by: `'payos_api'` },
  product_source: { image_status: `'verified'` },
  return_item: { reason: `'other'` },
};

const nameOf = (table: string): string => `${schemaOf(table)}."${table}"`;

let server: Sequelize;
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
  for (const table of MAPPED_TABLES) await insert(table);
};

beforeAll(async () => {
  // A database of its own: other tests run the migrations again at the same time.
  server = new Sequelize(inject('databaseUrl'), { logging: false });
  await server.query('create database baseline');
  const url = new URL(inject('databaseUrl'));
  url.pathname = '/baseline';
  sequelize = new Sequelize(url.href, { logging: false });
  await createMigrator(sequelize).up();
  await insertOneRowPerTable();
});
afterAll(async () => {
  await sequelize.close();
  await server.query('drop database baseline');
  await server.close();
});

it('has every mapped table in the schema of its module', async () => {
  const tables = await sequelize.query<{ name: string }>(
    `select format('%s."%s"', schemaname, tablename) as name from pg_tables`,
    { type: QueryTypes.SELECT },
  );
  expect(tables.map(({ name }) => name)).toEqual(expect.arrayContaining(MAPPED_TABLES.map(nameOf)));
});

it('accepts explicit ids, so that the load can keep the old ones', async () => {
  const identities = await sequelize.query<{ schema: string; table: string }>(
    `select table_schema as "schema", table_name as "table" from information_schema.columns where is_identity = 'YES'`,
    { type: QueryTypes.SELECT },
  );
  const mapped = identities.filter(({ table }) => MAPPED_TABLES.includes(table));
  // `agent_setting` and `market_source` have a text key.
  expect(mapped).toHaveLength(MAPPED_TABLES.length - 2);
  for (const { schema, table } of mapped) {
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
    await expect(run(`update payments.money_operation set ${change}`)).rejects.toThrow('Refund terms are immutable');
  });

  it('lets an operation move on: approval, payout and other details', async () => {
    await run(
      `update payments.money_operation set status = 'approved', approved_by_user_id = ${String(ID)}, version = 1`,
    );
    await run(
      `update payments.money_operation set status = 'completed', completed_at = now(), provider_reference = 'FT1',
       provider_event_key = 'event-1', details = details || '{"payoutId": "1"}'`,
    );
    const [operation] = await sequelize.query(`select status, details from payments.money_operation`, {
      type: QueryTypes.SELECT,
    });
    expect(operation).toEqual({ status: 'completed', details: { payoutId: '1' } });
  });

  it('refuses to remove an operation', async () => {
    await expect(run('delete from payments.money_operation')).rejects.toThrow('Refund records are append-only');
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
