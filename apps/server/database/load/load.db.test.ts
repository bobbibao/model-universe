import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { Client } from 'pg';
import { beforeAll, describe, expect, inject, it } from 'vitest';
import { createDatabase } from '../../test/support/test-environment.js';
import { loadShop } from './load-shop.js';
import { MAPPED_TABLES } from './mapping.js';
import { LAST_OLD_MIGRATION, OLD_MIGRATION_COUNT } from './preflight.js';
import { differencesOf, type ILoadReport } from './report.js';
import { NEW_SCHEMAS } from './reset.js';

const query = async (url: string, sql: string): Promise<unknown[]> => {
  const client = new Client({ connectionString: url });
  await client.connect();
  try {
    return (await client.query(sql)).rows as unknown[];
  } finally {
    await client.end();
  }
};

const createCopyOf = async (template: string): Promise<string> => {
  const name = `source_${randomUUID().replaceAll('-', '')}`;
  await query(inject('databaseUrl'), `create database ${name} template ${template}`);
  const url = new URL(inject('databaseUrl'));
  url.pathname = name;
  return url.href;
};

/** The old tables as docs/MAPPING.md lists them. */
const OLD_TABLES = readFileSync(join(import.meta.dirname, '../docs/MAPPING.md'), 'utf8')
  .split('\n### ')
  .slice(1)
  .map((section) => ({
    table: section.split('`')[1]!,
    columns: [...section.matchAll(/^\| (\w+) +\| [^|]+ \| (.+?) +\| (yes|no) +\|/gm)].map(
      ([, name, type, nullable]) => ({
        name: name!,
        type: type!,
        labels: /^enum .*\((.*)\)$/.exec(type!)?.[1]?.split(', '),
        isRequired: nullable === 'no',
      }),
    ),
  }));

const SAMPLES: Readonly<Record<string, string>> = {
  boolean: 'true',
  jsonb: `'{}'`,
  timestamptz: `'2026-01-02 03:04:05.123456+07'`,
  date: `'2026-01-02'`,
  uuid: `'00000000-0000-4000-8000-000000000001'`,
};

const createTable = ({ table, columns }: (typeof OLD_TABLES)[number]) => {
  const definitions = columns.map(({ name, type, labels, isRequired }) => {
    const oldType = labels ? `"enum_${table}_${name}"` : type.startsWith('integer, serial') ? 'serial' : type;
    return `"${name}" ${oldType} ${isRequired ? 'not null' : ''}`;
  });
  const enums = columns.flatMap(({ name, labels }) =>
    labels ? `create type "enum_${table}_${name}" as enum (${labels.map((label) => `'${label}'`).join(', ')});` : [],
  );
  return `${enums.join('')} create table "${table}" (${definitions.join(', ')});`;
};

/** A row with `values` and something valid in every other required column; ids and references are 1. */
const insertRow = (table: string, values: Readonly<Record<string, string>> = {}) => {
  const columns = OLD_TABLES.find((old) => old.table === table)!.columns.filter(
    ({ name, type, isRequired }) => name in values || (isRequired && !type.includes('serial')),
  );
  const row = columns.map(
    ({ name, type, labels }) => values[name] ?? (labels ? `'${labels[0]!}'` : (SAMPLES[type] ?? `'1'`)),
  );
  return `insert into "${table}" (${columns.map(({ name }) => `"${name}"`).join(', ')}) values (${row.join(', ')});`;
};

/** The first row of every table that needs more than the samples: for a check of the new tables, or for the figures. */
const FIRST_ROWS: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  order_payment_link: { orderId: '1', status: `'PENDING'` },
  order_prepayment: { kind: `'receipt'`, amountVnd: '50', externalReference: `'HOLD-1'` },
  order_receipt: { amountVnd: '70' },
  payment_source: { verifiedBy: `'payos_api'` },
  money_operation: { status: `'approved'`, amountVnd: '9' },
  reservation: { depositTransferredVnd: '50' },
  reservation_payment: { kind: `'receipt'`, amountVnd: '100' },
  buyback_payout: { direction: `'shop_pays'` },
  pawn_contract: { status: `'DUE_GRACE'` },
  pawn_payment: {
    kind: `'disbursement'`,
    amountVnd: '1000',
    principalVnd: '1000',
    interestVnd: '0',
    creditAppliedVnd: '0',
  },
  pawn_disposal_entry: { kind: `'surplus'`, costsVnd: '0', externalReference: `'surplus-1'` },
  partner_guarantee_payment: { kind: `'receipt'`, amountVnd: '200' },
  loyalty_ledger: { balanceDelta: '-5' },
};

const ODD_TEXT = `O'Brien "x" \\ {a,b}, NULL\n\tế 🚗`;
const MORE_ROWS = [
  // The child comes before its parent.
  insertRow('product', {
    id: '2',
    uuid: 'gen_random_uuid()',
    slug: `'child'`,
    sku: `'child'`,
    parentProductId: '3',
    description: `'${ODD_TEXT.replace(`'`, `''`)}'`,
    descriptionEn: `''`,
    descriptionVi: 'null',
    rating: '0.1::float8 + 0.2::float8',
    packaging: `'{"b": 1.10, "a": [null, "\\""], "camelCase": 12345678901234567890}'`,
    productionDate: `'infinity'`,
  }),
  insertRow('product', { id: '3', uuid: 'gen_random_uuid()', slug: `'parent'`, sku: `'parent'` }),
  insertRow('order', { id: '2', status: `'CANCELLED'`, total: '1000', subtotal: '1000', prepaidVnd: '30' }),
  insertRow('order_prepayment', { orderId: '2', kind: `'receipt'`, amountVnd: '30', externalReference: `'bank-1'` }),
  insertRow('order_prepayment', { orderId: '2', kind: `'refund'`, amountVnd: '10', externalReference: `'bank-2'` }),
  insertRow('reservation_payment', { kind: `'unallocated_receipt'`, amountVnd: '20', externalReference: `'bank-3'` }),
  insertRow('reservation_payment', { kind: `'refund'`, amountVnd: '10', externalReference: `'bank-4'` }),
  insertRow('buyback_request', { requestKey: `'2'`, status: `'awaiting_payout'`, finalOffer: `'{"amountVnd": 500}'` }),
  insertRow('buyback_request', {
    requestKey: `'3'`,
    status: `'awaiting_payout'`,
    finalOffer: `'{"amountVnd": 500}'`,
    tradeQuote: `'{"differenceVnd": 40}'`,
  }),
  insertRow('pawn_payment', {
    kind: `'redemption'`,
    amountVnd: '310',
    principalVnd: '300',
    interestVnd: '40',
    creditAppliedVnd: '30',
    externalReference: `'bank-5'`,
  }),
  insertRow('pawn_payment', {
    kind: `'extension_credit'`,
    amountVnd: '90',
    principalVnd: '0',
    interestVnd: '0',
    creditAppliedVnd: '0',
    externalReference: `'bank-6'`,
  }),
  insertRow('partner_guarantee_payment', { kind: `'refund'`, amountVnd: '50', externalReference: `'bank-7'` }),
  insertRow('order_payment_link', { reservationId: '1', orderId: '1', providerOrderCode: '2', status: `'PAID'` }),
  insertRow('order_payment_link', { checkoutSessionId: '404', providerOrderCode: '3', status: `'EXPIRED'` }),
  insertRow('checkout_session', { requestKey: `'2'`, orderId: '404' }),
  // Two ids were used by orders that are gone.
  `select setval('order_id_seq', 4)`,
];

let sourceUrl: string;
beforeAll(async () => {
  sourceUrl = await createCopyOf('template0');
  await query(
    sourceUrl,
    [
      'create table "SequelizeMeta" (name text)',
      ...['finance_fixture_manifest', 'ci_event', 'ci_notification'].map(
        (table) => `create table ${table} (id int); insert into ${table} values (1)`,
      ),
      `insert into "SequelizeMeta" select '2020-' || n from generate_series(2, ${OLD_MIGRATION_COUNT}) n`,
      `insert into "SequelizeMeta" values ('${LAST_OLD_MIGRATION}')`,
      ...OLD_TABLES.map(createTable),
      ...OLD_TABLES.map(({ table }) => insertRow(table, FIRST_ROWS[table])),
      ...MORE_ROWS,
    ].join(';\n'),
  );
});

describe('loading the old shop database', () => {
  let targetUrl: string;
  let first: ILoadReport;
  beforeAll(async () => {
    targetUrl = await createDatabase();
    first = await loadShop({ sourceUrl, targetUrl, shouldReplace: false });
  });

  it('copies every table and commits only equal checks', () => {
    expect(first.isCommitted).toBe(true);
    expect(differencesOf(first)).toEqual([]);
    expect(first.tables).toHaveLength(MAPPED_TABLES.length);
    expect(first.tables.filter(({ target }) => target?.rows === '0')).toEqual([]);
  });

  it('keeps every value exactly as it was', async () => {
    expect(
      await query(
        targetUrl,
        `select description, description_en, description_vi, rating::text, packaging::text, parent_product_id,
           production_date::text, (created_at at time zone 'UTC')::text as created_at
         from products.product where id = 2`,
      ),
    ).toEqual([
      {
        description: ODD_TEXT,
        description_en: '',
        description_vi: null,
        rating: '0.30000000000000004',
        packaging: '{"a": [null, "\\""], "b": 1.10, "camelCase": 12345678901234567890}',
        parent_product_id: 3,
        production_date: 'infinity',
        created_at: '2026-01-01 20:04:05.123456',
      },
    ]);
  });

  it('names what a payment link pays for', async () => {
    const links = 'select payable_type, payable_id, order_id from payments.payment_link order by id';
    expect(await query(targetUrl, links)).toEqual([
      { payable_type: 'order', payable_id: 1, order_id: 1 },
      { payable_type: 'reservation', payable_id: 1, order_id: 1 },
      { payable_type: 'checkout_session', payable_id: 404, order_id: null },
    ]);
  });

  it('continues the ids after the last one that was used', async () => {
    const next = `select nextval(pg_get_serial_sequence('orders."order"', 'id'))::int as id`;
    expect(await query(await loaded(), next)).toEqual([{ id: 5 }]);
  });

  it('reports the money, points and stock of the shop', () => {
    const figures = Object.fromEntries(
      first.figures.map(({ name, target }) => [name, `${target?.count ?? ''} / ${target?.total ?? ''}`]),
    );
    expect(figures).toEqual({
      'Received before delivery: receipt': '1 / 30',
      'Received before delivery: receipt moved from a reservation': '1 / 50',
      'Received on delivery: receipt': '1 / 70',
      'Paid back: before delivery': '1 / 10',
      'Paid back: after delivery': '1 / 3',
      'Reservation money held: held': '4 / 60',
      'Owed on cancelled orders: owed': '1 / 20',
      'Open orders, payouts, refunds: order PROCESSING': '1 / 1',
      'Open orders, payouts, refunds: order CANCELLED': '1 / 1000',
      'Open orders, payouts, refunds: money operation approved': '1 / 9',
      'Open orders, payouts, refunds: return REQUESTED': '1 / 0',
      'Trade-ins agreed, not paid: shop pays': '1 / 500',
      'Trade-ins agreed, not paid: customer pays': '1 / 40',
      'Pawn loans outstanding: principal': '2 / 700',
      'Pawn interest credit: credit': '3 / 60',
      'Held for sellers: held': '2 / 150',
      'Points: customers in debt': '1 / -5',
      'Stock: in stock': '3 / 3',
      'Stock: allocated to reservations': '1 / 1',
    });
  });

  it('lists what was already wrong in the old data', () => {
    expect(first.warnings).toEqual([
      { name: 'Payment links for something that is gone', count: '1', examples: '{3}' },
      { name: 'checkout_session.order_id without its order', count: '1', examples: '{404}' },
      { name: 'Sequences behind the newest id', count: '1', examples: '{product}' },
    ]);
  });

  it('runs again only when asked to replace, with the same result', async () => {
    await expect(loadShop({ sourceUrl, targetUrl, shouldReplace: false })).rejects.toThrow(
      'already has rows in orders."order"',
    );
    const second = await loadShop({ sourceUrl, targetUrl, shouldReplace: true });
    expect(second).toEqual({ ...first, startedAt: second.startedAt, seconds: second.seconds });
  });

  it.each([
    ['outbox.inbox', `values ('payments', 'message-1', 1)`],
    ['platform.idempotency_key', `values ('key', null, 'print', null, now())`],
  ])('never replaces a database the new system already writes to: %s', async (table, row) => {
    const liveUrl = await loaded();
    await query(liveUrl, `insert into ${table} ${row}`);
    await expect(loadShop({ sourceUrl, targetUrl: liveUrl, shouldReplace: true })).rejects.toThrow(`${table} has rows`);
    expect(await query(liveUrl, 'select id from orders."order" order by id')).toEqual([{ id: 1 }, { id: 2 }]);
  });

  it('refuses to load a database into itself or into the old shop', async () => {
    await expect(loadShop({ sourceUrl, targetUrl: sourceUrl, shouldReplace: true })).rejects.toThrow('same database');
    const oldUrl = await createCopyOf(new URL(sourceUrl).pathname.slice(1));
    await expect(loadShop({ sourceUrl, targetUrl: oldUrl, shouldReplace: true })).rejects.toThrow('old shop');
  });

  async function loaded(): Promise<string> {
    const url = await createDatabase();
    await loadShop({ sourceUrl, targetUrl: url, shouldReplace: false });
    return url;
  }
});

describe('a load that would lose or change something', () => {
  const expectNothingCommitted = async (targetUrl: string) => {
    const state = `select (select count(*)::int from identity."user") as users, last_value::int, is_called from orders.order_id_seq`;
    expect(await query(targetUrl, state)).toEqual([{ users: 0, last_value: 1, is_called: false }]);
  };

  it.each([
    ['an unknown table', 'create table gift_card (id int)', 'unknown table gift_card'],
    ['an unknown column', 'alter table "order" add "giftVnd" int', 'Column order.giftVnd is unknown'],
    ['a missing column', 'alter table "order" drop note', 'orders.order.note has no counterpart'],
    ['another type', 'alter table "order" alter tax type bigint', 'Column order.tax is bigint'],
    ['a newer source', `insert into "SequelizeMeta" values ('2027-01-01')`, '83 migrations up to 2027-01-01'],
    ['an unknown enum value', `alter type "enum_order_status" add value 'LOST'`, 'refuses "LOST"'],
    [
      'a value the new checks refuse',
      `update order_receipt set "amountVnd" = 0`,
      'order_receipt: 1 rows break the check',
    ],
    [
      'a payment link with two owners',
      'update order_payment_link set "reservationId" = 1, "checkoutSessionId" = 1 where id = 1',
      'order_payment_link: 1 rows would lose a value',
    ],
    [
      'an unknown payment status',
      `update order_payment_link set status = 'LOST' where id = 1`,
      'payment_link: 1 rows break the check payment_link_status_check',
    ],
    [
      'bank references that differ only in case',
      `insert into order_receipt ("orderId", "confirmedByUserId", "amountVnd", "externalReference", reason, "createdAt")
         select 2, "confirmedByUserId", 1, 'ft-a', reason, "createdAt" from order_receipt;
       update order_receipt set "externalReference" = 'FT-A' where "orderId" = 1`,
      'order_receipt_reference_key',
    ],
    [
      'a config key that exists twice',
      `insert into config ("configKey", "createdAt", "updatedAt") values ('twice', now(), now()), ('twice', now(), now())`,
      'config_config_key_key',
    ],
    ['a missing parent', 'delete from supplier', 'violates foreign key constraint'],
  ])('stops at %s', async (_, sql, message) => {
    const changedUrl = await createCopyOf(new URL(sourceUrl).pathname.slice(1));
    await query(changedUrl, sql);
    const targetUrl = await createDatabase();
    await expect(loadShop({ sourceUrl: changedUrl, targetUrl, shouldReplace: false })).rejects.toThrow(message);
    await expectNothingCommitted(targetUrl);
  });

  it.each([
    ['a changed value', 'new.amount_vnd := new.amount_vnd + 1; return new;'],
    ['a lost row', 'return null;'],
  ])('rolls back after %s', async (_, body) => {
    const targetUrl = await createDatabase();
    await query(
      targetUrl,
      `create function public.tamper() returns trigger language plpgsql as $$ begin ${body} end $$;
       create trigger tamper before insert on payments.order_receipt for each row execute function public.tamper()`,
    );
    const report = await loadShop({ sourceUrl, targetUrl, shouldReplace: false });
    expect(report.isCommitted).toBe(false);
    expect(differencesOf(report).map(({ name }) => name)).toEqual([
      'payments.order_receipt',
      'Received on delivery: receipt',
    ]);
    await expectNothingCommitted(targetUrl);
  });
});

it('knows every schema the migrations create', async () => {
  const schemas = await query(
    inject('databaseUrl'),
    `select nspname as name from pg_namespace where nspname !~ '^(pg_|information_schema|public)'`,
  );
  expect(schemas.map((row) => (row as { name: string }).name).sort()).toEqual([...NEW_SCHEMAS].sort());
});
