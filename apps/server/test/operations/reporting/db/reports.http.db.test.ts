import { randomUUID } from 'node:crypto';
import { Sequelize } from 'sequelize-typescript';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { businessDay, businessTime } from '#common/domain/business-day.js';
import { addOrder } from '#test/fakes/order-rows.js';
import { addProduct } from '#test/fakes/product-rows.js';
import { signedInAs } from '#test/support/fake-actor.resolver.js';
import { insertRow } from '#test/support/insert-row.js';
import { startApi } from '#test/support/test-apps.js';

const admin = signedInAs({ userId: 9, role: 'ADMIN' });
const DAY = new Date('2026-10-25T12:00:00+07:00');
const THIS_MONTH = businessDay(new Date()).slice(0, 'YYYY-MM'.length);

let app: Awaited<ReturnType<typeof startApi>>;
let sequelize: Sequelize;
const add = (table: string, columns: Readonly<Record<string, unknown>>) =>
  insertRow(sequelize, table, { created_at: DAY, ...columns });
const get = (path: string) => request(app.getHttpServer()).get(`/api/v1/admin/reports/${path}`).set(admin);

beforeAll(async () => {
  app = await startApi();
  sequelize = app.get(Sequelize);
  await sequelize.query(
    `INSERT INTO identity."user" (id, email, password_hash, first_name, last_name, role, created_at, updated_at)
     SELECT id, id || '@test.example', '-', 'Bảo', 'Lê', CASE WHEN id = 9 THEN 'ADMIN' ELSE 'USER' END, now(), now()
       FROM unnest(ARRAY[1, 2, 9]) AS id`,
  );
});
afterAll(() => app.close());

interface ISummary {
  readonly profitVnd: number | null;
}
interface IReport {
  readonly current: ISummary;
  readonly previous: ISummary;
}

describe('the business report', () => {
  let kit: number;
  beforeAll(async () => {
    kit = await addProduct(sequelize);
    await addProduct(sequelize, { is_archived: true, stock: 50 });
    await addProduct(sequelize, { partner_id: null, stock: 0 });

    const order = await addOrder(sequelize, [kit], {
      status: 'DELIVERED',
      created_at: DAY,
      delivered_at: DAY,
      discount_vnd: 100_000,
      shipping_fee_vnd: 30_000,
      total_vnd: 930_000,
      benefit_snapshot: JSON.stringify({
        scope: 'shop_owned',
        voucher: { couponCode: 'MEMBER-1', discountVnd: 60_000 },
        rank: { discountVnd: 40_000 },
      }),
    });
    const [lineId] = order.lineIds;
    await sequelize.query(`UPDATE orders.order_item SET model_snapshot = '{"financeListUnitVnd": 1100000}'`);
    // The latest version counts.
    for (const [index, unitCostVnd] of [1, 600_000].entries())
      await add('finance.finance_order_review', {
        order_id: order.id,
        version: index + 1,
        items: JSON.stringify([{ orderItemId: lineId, unitCostVnd }]),
        costs_reviewed: true,
        note: '-',
        actor_user_id: 9,
      });
    await addOrder(sequelize, [kit], { status: 'CANCELLED', created_at: DAY });

    const costTypeId = await add('finance.finance_cost_type', {
      name: 'Tape',
      category: 'PACKAGING',
      basis: 'QUANTITY',
      unit_cost_vnd: 50_000,
      unit: 'roll',
      updated_at: DAY,
    });
    await add('finance.finance_expense', {
      cost_type_id: costTypeId,
      request_key: randomUUID(),
      request_digest: '-',
      incurred_at: DAY,
      name_snapshot: 'Tape',
      category_snapshot: 'PACKAGING',
      basis_snapshot: 'QUANTITY',
      type_version: 1,
      quantity: 1,
      unit_cost_vnd: 50_000,
      amount_vnd: 50_000,
      note: '-',
      actor_user_id: 9,
    });

    const paid = { actor_user_id: 9, reason: '-' };
    const reference = () => ({ external_reference: randomUUID() });
    await add('payments.order_receipt', { ...paid, ...reference(), order_id: order.id, amount_vnd: 730_000 });
    await add('payments.order_prepayment', {
      ...paid,
      ...reference(),
      order_id: order.id,
      kind: 'receipt',
      amount_vnd: 200_000,
    });
    await add('payments.order_prepayment', {
      ...paid,
      ...reference(),
      order_id: order.id,
      kind: 'refund',
      amount_vnd: 10_000,
    });
    await add('payments.order_refund', {
      ...paid,
      ...reference(),
      order_id: order.id,
      merchandise_vnd: 80_000,
      shipping_vnd: 5_000,
    });
    await add('products.catalog_intake', {
      product_id: kit,
      source_type: 'catalog_create',
      source_id: '1',
      quantity: 5,
      unit_cost_vnd: 500_000,
      created_at: new Date('2020-01-01T00:00:00Z'),
      updated_at: DAY,
    });
  });

  it('brings the orders, the ledgers and the shelf together', async () => {
    const answer = await get('business?from=2026-10-01&to=2026-10-31').expect(200);
    expect(answer.body).toMatchObject({
      from: '2026-10-01',
      to: '2026-10-31',
      previousFrom: '2026-08-31',
      previousTo: '2026-09-30',
      granularity: 'day',
      current: {
        orders: 1,
        cancelledOrders: 1,
        refundedOrders: 1,
        soldMerchandiseVnd: 1_000_000,
        markdownVnd: 100_000,
        netRevenueVnd: 845_000,
        verifiedCashNetVnd: 835_000,
        cogsVnd: 600_000,
        expenseVnd: 50_000,
        profitVnd: 195_000,
        promotions: { memberVnd: 60_000, voucherVnd: 0, rankVnd: 40_000, confirmedShopFundedVnd: 100_000 },
        topProducts: [{ productId: kit, name: 'RX-78-2', quantity: 1, merchandiseVnd: 1_000_000 }],
      },
      previous: { orders: 0, profitVnd: 0 },
      stock: { units: 5, referenceValueVnd: 2_500_000, uncostedUnits: 0, undatedUnits: 0, aging: [{ id: kit }] },
    });
    expect((answer.body as { series: object[] }).series).toHaveLength(31);
  });

  it('takes the cost of returned goods back once they are on the shelf', async () => {
    const [sold] = (await sequelize.query('SELECT order_id, id FROM orders.order_item ORDER BY id LIMIT 1'))[0] as {
      order_id: number;
      id: number;
    }[];
    const returned = await add('returns.return_request', { order_id: sold!.order_id, user_id: 1, updated_at: DAY });
    await add('returns.return_item', {
      return_request_id: returned,
      order_item_id: sold!.id,
      quantity: 1,
      reason: 'defective',
      restocked_at: new Date('2026-11-02T12:00:00+07:00'),
      updated_at: DAY,
    });
    const november = (await get('business?from=2026-11-01&to=2026-11-30').expect(200)).body as IReport;
    expect(november.current).toMatchObject({ orders: 0, cogsVnd: -600_000, profitVnd: 600_000 });
    expect(november.previous.profitVnd).toBe(195_000);
  });

  it.each(['from=2026-10-02&to=2026-10-01', 'from=2025-01-01&to=2026-10-01', 'from=2026-02-30'])(
    'refuses the period %s',
    async (period) => {
      expect((await get(`business?${period}`)).status).toBe(400);
    },
  );
});

describe('the work that waits', () => {
  it('counts what the shop has to do next, for everybody who works there', async () => {
    const read = (role: 'STAFF' | 'USER') =>
      request(app.getHttpServer())
        .get('/api/v1/admin/reports/waiting-work')
        .set(signedInAs({ userId: 2, role }));
    const before = (await read('STAFF').expect(200)).body as object;
    expect(before).toMatchObject({ contacts: 0, partnerListings: 0, priceApprovals: 0 });
    const now = { created_at: new Date(), updated_at: new Date() };
    const message = { name: 'Lan', email: 'a@test.example', message: '-', ...now };
    await insertRow(sequelize, 'engagement.contact_message', message);
    await insertRow(sequelize, 'engagement.contact_message', { ...message, status: 'HANDLED' });
    expect((await read('STAFF').expect(200)).body).toEqual({
      ...before,
      contacts: 1,
    });
    await read('USER').expect(403);
  });
});

describe('the overview', () => {
  beforeAll(async () => {
    const kits = [await addProduct(sequelize), await addProduct(sequelize)];
    const started = businessTime(`${THIS_MONTH}-01`);
    await addOrder(sequelize, kits, { user_id: 2, created_at: started, total_vnd: 2_000_000, discount_vnd: 50_000 });
    await addOrder(sequelize, kits, { user_id: 2, created_at: new Date(started.getTime() - 1), total_vnd: 300_000 });
    await addOrder(sequelize, kits, { user_id: 2, created_at: started, status: 'CANCELLED' });
    const supplierId = await add('inventory.supplier', { name: 'Bandai', updated_at: DAY });
    await add('inventory.stock_import', {
      supplier_id: supplierId,
      created_by_user_id: 9,
      total_cost_vnd: 3_000_000_000,
      created_at: started,
      updated_at: DAY,
    });
  });

  it('gives a month its orders by the calendar of Vietnam, without cancelled ones', async () => {
    const months = (await get('monthly?months=2').expect(200)).body as { revenueVnd: number }[];
    expect(months).toHaveLength(2);
    expect(months[1]).toEqual({
      month: THIS_MONTH,
      revenueVnd: 2_000_000,
      orders: 1,
      discountVnd: 50_000,
      newCustomers: 2,
      importCostVnd: 3_000_000_000,
    });
    expect((await get('monthly').expect(200)).body).toHaveLength(12);
  });

  it('lists the best products and customers, equal ones by id', async () => {
    const products = (await get('best-products?limit=2').expect(200)).body as { productId: number; quantity: number }[];
    expect(products.map(({ quantity }) => quantity)).toEqual([2, 2]);
    expect(products[0]!.productId).toBeLessThan(products[1]!.productId);
    expect((await get('best-customers').expect(200)).body).toEqual([
      { userId: 2, name: 'Lê Bảo', email: '2@test.example', orders: 2, spentVnd: 2_300_000 },
      { userId: 1, name: 'Lê Bảo', email: '1@test.example', orders: 1, spentVnd: 930_000 },
    ]);
  });

  it('shares out the orders, the products and the accounts', async () => {
    expect((await get('distributions').expect(200)).body).toEqual({
      orderStatus: [
        { label: 'CANCELLED', value: 2 },
        { label: 'DELIVERED', value: 1 },
        { label: 'PROCESSING', value: 2 },
      ],
      categoryShare: [],
      stockAvailability: { inStock: 3, outOfStock: 1 },
      userRoles: [
        { label: 'ADMIN', value: 1 },
        { label: 'USER', value: 2 },
      ],
    });
  });

  it.each(['monthly?months=25', 'monthly?months=0', 'best-products?limit=21', 'best-customers?limit=x'])(
    'refuses %s',
    async (path) => {
      expect((await get(path)).status).toBe(400);
    },
  );
});

it.each(['business', 'monthly', 'best-products', 'best-customers', 'distributions'])(
  '%s is only for an admin',
  async (path) => {
    expect((await get(path).set(signedInAs({ userId: 1, role: 'USER' }))).status).toBe(403);
    expect((await get(path).set(signedInAs({ userId: 8, role: 'STAFF' }))).status).toBe(403);
    expect((await request(app.getHttpServer()).get(`/api/v1/admin/reports/${path}`)).status).toBe(401);
  },
);
