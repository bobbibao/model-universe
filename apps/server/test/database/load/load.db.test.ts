import { beforeAll, describe, expect, inject, it } from 'vitest';
import { loadShop } from '#database/load/load-shop.js';
import { MAPPED_TABLES } from '#database/load/mapping.js';
import { OPEN_AMOUNTS } from '#database/load/open-amounts.js';
import { differencesOf, type ILoadReport, toMarkdown } from '#database/load/report.js';
import { NEW_SCHEMAS } from '#database/load/reset.js';
import { createDatabase } from '#test/support/test-environment.js';
import { createCopyOf, createOldShop, type IOldShop, OLD_VALUES, query } from './old-shop.js';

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
  commerce_evidence: { purpose: `'pawn'`, entityId: '5' },
};

const ODD_TEXT = `O'Brien "x" \\ {a,b}, NULL\n\tế 🚗`;
const moreRows = ({ insertRow }: IOldShop) => [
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
    socialOverlay: `'{"enabled": true, "text": "new {gia}"}'`,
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
  insertRow('order_item', { id: '2' }),
  insertRow('order_item', { id: '3' }),
  // An agreed refund of a return, paid checkouts without an order, and pawned goods that were sold or are for sale.
  insertRow('return_request', { id: '2', resolutionStatus: `'accepted'`, resolutionTerms: `'{"refundVnd": 35}'` }),
  insertRow('checkout_session', { requestKey: `'3'`, status: `'PAID'`, paidVnd: '11' }),
  insertRow('checkout_session', { requestKey: `'4'`, status: `'FAILED'`, paidVnd: '7' }),
  ...[
    ['2', 'disposed', 'disbursement', '1000'],
    ['3', 'disposed', 'disbursement', '100'],
    ['4', 'returned', 'extension_credit', '9'],
  ].flatMap(([id = '', status = '', kind = '', amountVnd = '']) => [
    insertRow('pawn_contract', { id, requestKey: `'${id}'`, status: `'${status}'` }),
    insertRow('pawn_payment', {
      ...{ pawnContractId: id, kind: `'${kind}'`, amountVnd, externalReference: `'pawn-${id}'` },
      ...{ principalVnd: kind === 'disbursement' ? amountVnd : '0', interestVnd: '0', creditAppliedVnd: '0' },
    }),
  ]),
  insertRow('pawn_disposal_entry', {
    ...{ pawnContractId: '2', kind: `'sale'`, amountVnd: '600', costsVnd: '100', orderItemId: '2', prepaymentId: '1' },
    statement: `'{"surplusVnd": 0}'`,
  }),
  insertRow('pawn_disposal_entry', {
    ...{ pawnContractId: '3', kind: `'sale'`, amountVnd: '200', costsVnd: '0', orderItemId: '3', prepaymentId: '1' },
    statement: `'{"surplusVnd": 80}'`,
  }),
  insertRow('pawn_disposal_entry', {
    ...{ pawnContractId: '3', kind: `'surplus'`, amountVnd: '30', costsVnd: '0', externalReference: `'surplus-3'` },
  }),
  // Two ids were used by orders that are gone.
  `select setval('order_id_seq', 4)`,
];

let sourceUrl: string;
beforeAll(async () => {
  const shop = await createOldShop();
  sourceUrl = shop.url;
  await query(
    sourceUrl,
    [
      'create table if not exists ci_event (id int); insert into ci_event values (1)',
      ...MAPPED_TABLES.map((table) => shop.insertRow(table, FIRST_ROWS[table])),
      ...moreRows(shop),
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
      first.figures
        .filter(({ name }) => !/^(Open:|Private files)/.test(name))
        .map(({ name, target }) => [name, `${target?.count ?? ''} / ${target?.total ?? ''}`]),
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
      'Open orders, payouts, refunds: return REQUESTED': '2 / 0',
      'Trade-ins agreed, not paid: shop pays': '1 / 500',
      'Trade-ins agreed, not paid: customer pays': '1 / 40',
      'Pawn loans outstanding: principal': '2 / 700',
      'Pawn interest credit: credit': '6 / 69',
      'Held for sellers: held': '2 / 150',
      'Points: customers in debt': '1 / -5',
      'Text on photos': '1 / ',
      'Stock: in stock': '3 / 3',
      'Stock: allocated to reservations': '1 / 1',
    });
  });

  it('moves the text on the photos of a product to marketing', async () => {
    const [text] = await query(
      targetUrl,
      'select product_id, content from marketing.product_photo_text where product_id = 2',
    );
    expect(text).toEqual({ product_id: 2, content: { enabled: true, text: 'new {gia}' } });
  });

  it('adds up what the shop owed and was owed when it closed', () => {
    const totals: Record<string, number> = {};
    for (const { name, target } of first.figures) {
      const kind = /^Open: \w+ \((.+)\)$/.exec(name)?.[1];
      if (kind) totals[kind] = (totals[kind] ?? 0) + Number(target?.amount);
    }
    expect(totals).toEqual({
      // Held for order 1, a checkout, hold 1 and a pawn.
      'customer deposits': 1 + 11 + 60 + 60,
      // For order 2, a checkout, a return and two pawns.
      'refunds to pay': 20 + 7 + 35 + 9 + 50,
      partners: 150,
      'buybacks to pay': 500,
      // 700 are open; the goods of a loan of 1000 brought 500 after their costs, those of 100 more than that.
      'pawn loans to collect': 700 + (1000 - 500),
    });
  });

  it('makes the evidence of the old shop private files of the new one, under the same ids', async () => {
    const files = `select id, key, purpose, record_id, uploaded_by_user_id, sha256 from media.media_object`;
    expect(await query(targetUrl, files)).toEqual([
      { id: 1, key: 'evidence/1', purpose: 'pawn', record_id: 5, uploaded_by_user_id: 1, sha256: '1' },
    ]);
    const next = `select nextval('media.media_object_id_seq')::int as id`;
    expect(await query(await loaded(), next)).toEqual([{ id: 2 }]);
  });

  it('lists what was already wrong in the old data', () => {
    expect(first.warnings).toEqual([
      {
        name: 'Paid checkouts that never became an order (owed to the customer, unless paid back by hand)',
        count: '3',
        examples: '{"1: 1","3: 11","4: 7"}',
      },
      {
        name: 'Trade-ins where the customer still owes the difference',
        count: '1',
        examples: '{"3: 40"}',
      },
      { name: 'Payment links for something that is gone', count: '1', examples: '{3}' },
      { name: 'checkout_session.order_id without its order', count: '1', examples: '{404}' },
      {
        name: 'Sequences behind the newest id',
        count: '4',
        examples: '{order_item,pawn_contract,product,return_request}',
      },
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

describe('an old shop with every value its code knows', () => {
  const ROWS = 36;
  let shopUrl: string;
  let targetUrl: string;
  let first: ILoadReport;
  beforeAll(async () => {
    const shop = await createOldShop();
    shopUrl = shop.url;
    const numbers = Array.from({ length: ROWS }, (_, index) => index + 1);
    const rows = MAPPED_TABLES.flatMap((table) =>
      numbers.map((number) => {
        const values = Object.entries(OLD_VALUES[table] ?? {}).map(([column, rule]) => [column, rule(number)] as const);
        return shop.numberedRow(table, number, Object.fromEntries(values));
      }),
    );
    await query(shopUrl, rows.join('\n'));
    targetUrl = await createDatabase();
    first = await loadShop({ sourceUrl: shopUrl, targetUrl, shouldReplace: false });
  });

  it('is loaded with nothing changed, and twice with the same result', async () => {
    expect(differencesOf(first)).toEqual([]);
    expect(first.isCommitted).toBe(true);
    expect(first.tables.filter(({ target }) => target?.rows !== String(ROWS))).toEqual([]);
    const second = await loadShop({ sourceUrl: shopUrl, targetUrl, shouldReplace: true });
    expect(second).toEqual({ ...first, startedAt: second.startedAt, seconds: second.seconds });
  });

  it('has every kind of open amount in the made-up shop', () => {
    const opened = first.figures.flatMap(({ name }) => /^Open: (\w+)/.exec(name)?.[1] ?? []);
    expect(opened).toEqual(Object.keys(OPEN_AMOUNTS).sort());
  });

  it('keeps every status of every table', async () => {
    const statuses = await query(
      targetUrl,
      `select count(distinct o.status)::int as orders, count(distinct h.status)::int as holds,
           count(distinct p.status)::int as pawns, count(distinct b.status)::int as buybacks,
           count(distinct s.status)::int as shipments, count(distinct l.status)::int as links
         from orders."order" o join reservations.reservation h using (id) join trade_in.pawn_contract p using (id)
         join trade_in.buyback_request b using (id) join shipping.order_shipment s using (id)
         join payments.payment_link l using (id)`,
    );
    expect(statuses).toEqual([{ orders: 4, holds: 10, pawns: 12, buybacks: 11, shipments: 11, links: 8 }]);
  });
});

describe('what a person has to know before the shop opens', () => {
  let shopUrl: string;
  beforeAll(async () => {
    const shop = await createOldShop();
    shopUrl = shop.url;
    const message = (id: number, channel: string, status: string, attemptCount = 0) =>
      shop.insertRow('notification_delivery', {
        ...{ id: String(id), channel: `'${channel}'`, status: `'${status}'`, attemptCount: String(attemptCount) },
        dedupeKey: `'${id}'`,
      });
    const paidCheckouts = Array.from({ length: 12 }, (_, index) =>
      shop.insertRow('checkout_session', {
        ...{ requestKey: `'failed-${index}'`, status: `'FAILED'`, paidVnd: String(1000 + index) },
      }),
    );
    const buyback = (id: number, differenceVnd: number) =>
      shop.insertRow('buyback_request', {
        ...{ id: String(id), requestKey: `'${id}'`, status: `'awaiting_payout'` },
        tradeQuote: `'{"differenceVnd": ${differenceVnd}}'`,
      });
    await query(
      shopUrl,
      [
        shop.insertRow('user'),
        ...[message(1, 'email', 'pending'), message(2, 'email', 'failed', 2), message(3, 'telegram', 'pending')],
        ...[message(4, 'email', 'failed', 5), message(5, 'email', 'sent', 1), message(6, 'telegram', 'cancelled')],
        ...paidCheckouts,
        shop.insertRow('checkout_session', { requestKey: `'open'`, status: `'OPEN'`, paidVnd: '5' }),
        ...[buyback(1, 300), buyback(2, -300)],
      ].join('\n'),
    );
  });
  const statuses = async (url: string) =>
    ((await query(url, 'select status from notifications.notification_delivery order by id')) as { status: string }[])
      .map(({ status }) => status)
      .join(' ');

  it('names every amount to decide about, and counts the messages that would still go out', async () => {
    const targetUrl = await createDatabase();
    const { warnings, heldMessages } = await loadShop({ sourceUrl: shopUrl, targetUrl, shouldReplace: false });
    const checkouts = warnings.find(({ name }) => name?.startsWith('Paid checkouts'));
    expect(checkouts?.count).toBe('12');
    expect(checkouts?.examples).toContain('12: 1011');
    const found = Object.fromEntries(warnings.map(({ name, count, examples }) => [name, { count, examples }]));
    expect(found).toMatchObject({
      'Trade-ins where the customer still owes the difference': {
        count: '1',
        examples: '{"1: 300"}',
      },
      'Emails that would still go out': { count: '2', examples: '{1,2}' },
      'Telegram messages that would still go out': { count: '1', examples: '{3}' },
    });
    expect(heldMessages).toBe(0);
    expect(await statuses(targetUrl)).toBe('pending failed pending failed sent cancelled');
  });

  it('marks the waiting messages as not sent only when asked, and keeps every one', async () => {
    const targetUrl = await createDatabase();
    const report = await loadShop({ sourceUrl: shopUrl, targetUrl, shouldReplace: false, shouldHoldMessages: true });
    expect(report).toMatchObject({ isCommitted: true, heldMessages: 3 });
    expect(toMarkdown(report)).toContain('3 waiting messages were marked as not sent.');
    expect(await statuses(targetUrl)).toBe('skipped skipped skipped failed sent cancelled');
  });
});

it('opens the lots of the stock with what the newest receipts cost', async () => {
  const shop = await createOldShop();
  const product = (id: number, stock: number, importPrice: number, more: Readonly<Record<string, string>> = {}) =>
    shop.insertRow('product', {
      ...{ id: String(id), uuid: 'gen_random_uuid()', slug: `'${id}'`, sku: `'${id}'` },
      ...{ createdAt: `'2026-01-01 00:00Z'`, stock: String(stock), importPrice: String(importPrice), ...more },
    });
  const receipt = (id: number, day: string, items: readonly (readonly [number, number, number])[]) => [
    shop.insertRow('stock_import', { id: String(id), createdAt: `'${day} 00:00Z'` }),
    ...items.map(([productId, quantity, importPrice]) =>
      shop.insertRow('stock_import_item', {
        ...{ stockImportId: String(id), productId: String(productId) },
        ...{ quantity: String(quantity), importPrice: String(importPrice) },
      }),
    ),
  ];
  const rows = [
    ...['user', 'category', 'supplier', 'partner_profile'].map((table) => shop.insertRow(table)),
    // More came in than is left, less than is left, never at a known price, sold out, and the goods of a partner.
    ...[product(1, 3, 950), product(2, 4, 650), product(3, 2, 0), product(4, 0, 500)],
    product(5, 1, 500, { partnerId: '1' }),
    ...receipt(1, '2026-02-01', [
      [1, 5, 800],
      [2, 1, 700],
      [4, 1, 500],
    ]),
    ...receipt(2, '2026-03-01', [
      [1, 2, 900],
      [5, 1, 500],
    ]),
  ];
  await query(shop.url, rows.join('\n'));
  const targetUrl = await createDatabase();
  const { isCommitted } = await loadShop({ sourceUrl: shop.url, targetUrl, shouldReplace: false });
  expect(isCommitted).toBe(true);
  const lots = `select product_id, quantity, units_left, unit_cost_vnd, (received_at at time zone 'UTC')::date::text as day
    from inventory.stock_lot order by product_id, received_at`;
  expect(await query(targetUrl, lots)).toEqual([
    { product_id: 1, quantity: 1, units_left: 1, unit_cost_vnd: 800, day: '2026-02-01' },
    { product_id: 1, quantity: 2, units_left: 2, unit_cost_vnd: 900, day: '2026-03-01' },
    { product_id: 2, quantity: 3, units_left: 3, unit_cost_vnd: 650, day: '2026-01-01' },
    { product_id: 2, quantity: 1, units_left: 1, unit_cost_vnd: 700, day: '2026-02-01' },
    { product_id: 3, quantity: 2, units_left: 2, unit_cost_vnd: null, day: '2026-01-01' },
  ]);
});

it('remembers what an approved claim gave, so that a correction does not give it again', async () => {
  const shop = await createOldShop();
  const claim = (id: number, status: string, reference: string) =>
    shop.insertRow('loyalty_claim', {
      ...{ id: String(id), status: `'${status}'`, transactionReference: `'${reference}'` },
      ...{ verifiedReference: status === 'approved' ? `'${reference}'` : 'null' },
    });
  const rows = [
    shop.insertRow('user'),
    ...[claim(1, 'approved', 'FB-1'), claim(2, 'submitted', 'FB-2')],
    shop.insertRow('loyalty_ledger', { sourceReference: `'historical:FB-1'`, balanceDelta: '45', lifetimeDelta: '45' }),
  ];
  await query(shop.url, rows.join('\n'));
  const targetUrl = await createDatabase();
  await loadShop({ sourceUrl: shop.url, targetUrl, shouldReplace: false });
  expect(await query(targetUrl, 'select id, awarded_points from loyalty.loyalty_claim order by id')).toEqual([
    { id: 1, awarded_points: 45 },
    { id: 2, awarded_points: null },
  ]);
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
      `alter table order_receipt drop constraint order_receipt_amount_valid;
       set session_replication_role = replica; update order_receipt set "amountVnd" = 0`,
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
      `set session_replication_role = replica;
       insert into order_receipt ("orderId", "confirmedByUserId", "amountVnd", "externalReference", reason, "createdAt")
         select 2, "confirmedByUserId", 1, 'ft-a', reason, "createdAt" from order_receipt;
       update order_receipt set "externalReference" = 'FT-A' where "orderId" = 1`,
      'order_receipt_reference_key',
    ],
    [
      'a config key that exists twice',
      `insert into config ("configKey", "createdAt", "updatedAt") values ('twice', now(), now()), ('twice', now(), now())`,
      'config_config_key_key',
    ],
    [
      'a missing parent',
      'set session_replication_role = replica; delete from supplier',
      'violates foreign key constraint',
    ],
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
