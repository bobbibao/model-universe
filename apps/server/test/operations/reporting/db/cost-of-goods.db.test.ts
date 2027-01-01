import { Sequelize } from 'sequelize-typescript';
import request from 'supertest';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { type IStockCause, StockFacade } from '#modules/catalog/inventory/index.js';
import { addOrder } from '#test/fakes/order-rows.js';
import { addProduct } from '#test/fakes/product-rows.js';
import { signedInAs } from '#test/support/fake-actor.resolver.js';
import { insertRow } from '#test/support/insert-row.js';
import { startApi } from '#test/support/test-apps.js';

const admin = signedInAs({ userId: 9, role: 'ADMIN' });
const at = (day: string) => new Date(`${day}T12:00:00+07:00`);

let app: Awaited<ReturnType<typeof startApi>>;
let sequelize: Sequelize;
let kit: number;
let order: Awaited<ReturnType<typeof addOrder>>;
const get = async (path: string) =>
  (await request(app.getHttpServer()).get(`/api/v1/admin/${path}`).set(admin).expect(200)).body as object;
const add = (table: string, columns: Readonly<Record<string, unknown>>) =>
  insertRow(sequelize, table, { created_at: at('2026-10-25'), ...columns });
const stock = (move: 'take' | 'giveBack', cause: IStockCause, owner = cause) =>
  app
    .get<IUnitOfWork>(UNIT_OF_WORK)
    .run((transaction) => app.get(StockFacade)[move]([{ productId: kit, quantity: 1 }], cause, transaction, owner));

// Two units came in for 800,000 VND, three later ones for 900,000, which is the price the product shows. One is sold.
beforeAll(async () => {
  app = await startApi();
  sequelize = app.get(Sequelize);
  await sequelize.query(
    `INSERT INTO identity."user" (id, email, password_hash, first_name, last_name, role, created_at, updated_at)
     SELECT id, id || '@test.example', '-', 'Bảo', 'Lê', CASE WHEN id = 9 THEN 'ADMIN' ELSE 'USER' END, now(), now()
       FROM unnest(ARRAY[1, 9]) AS id`,
  );
  kit = await addProduct(sequelize, { stock: 5, import_price_vnd: 900_000 });
  for (const [day, quantity, price] of [
    ['2026-10-02', 3, 900_000],
    ['2026-10-01', 2, 800_000],
  ] as const) {
    const lot = { product_id: kit, quantity, units_left: quantity, unit_cost_vnd: price, received_at: at(day) };
    await add('inventory.stock_lot', lot);
  }
  order = await addOrder(sequelize, [kit], {
    status: 'DELIVERED',
    created_at: at('2026-10-25'),
    delivered_at: at('2026-10-26'),
  });
  await stock('take', { type: 'order', id: order.id });
});
afterAll(() => app.close());

it('values the shelf at what each lot cost, on every page', async () => {
  const report = await get('reports/business?from=2026-10-01&to=2026-10-31');
  expect(report).toMatchObject({ stock: { units: 4, referenceValueVnd: 3_400_000, uncostedUnits: 0 } });
  expect(await get('reports/products?from=2026-10-01&to=2026-10-31')).toMatchObject({
    stock: { units: 4, valueAtCostVnd: 3_400_000 },
  });
  expect(await get('products/stats')).toMatchObject({ totals: { stock: 4, costVnd: 3_400_000 } });
});

it('defaults to the most expensive unit and uses its cost for profit after review', async () => {
  const period = 'from=2026-10-01&to=2026-10-31';
  expect(await get(`reports/business?${period}`)).toMatchObject({ current: { cogsVnd: 900_000, profitVnd: null } });
  await add('finance.finance_order_review', {
    ...{ order_id: order.id, version: 1, costs_reviewed: true, note: '-', actor_user_id: 9 },
    items: JSON.stringify([{ orderItemId: order.lineIds[0], unitCostVnd: null }]),
  });
  expect(await get(`reports/business?${period}`)).toMatchObject({ current: { cogsVnd: 900_000, profitVnd: 100_000 } });
  expect(await get(`reports/products?${period}`)).toMatchObject({
    bestSellers: [{ productId: kit, units: 1, costVnd: 900_000 }],
    profit: { netSalesVnd: 1_000_000, costVnd: 900_000, grossProfitVnd: 100_000, coveredUnits: 1 },
    categoryProfits: [{ amountVnd: 100_000 }],
  });
});

it('takes the same cost back when the goods return', async () => {
  const now = { updated_at: at('2026-11-02') };
  const returned = await add('returns.return_request', { ...now, order_id: order.id, user_id: 1 });
  const id = await add('returns.return_item', {
    ...{ ...now, return_request_id: returned, order_item_id: order.lineIds[0], quantity: 1, reason: 'defective' },
    restocked_at: at('2026-11-02'),
  });
  await stock('giveBack', { type: 'return_item', id }, { type: 'order', id: order.id });
  expect(await get('reports/business?from=2026-11-01&to=2026-11-30')).toMatchObject({
    current: { cogsVnd: -900_000, profitVnd: 900_000 },
    previous: { cogsVnd: 900_000 },
    stock: { units: 5, referenceValueVnd: 4_300_000 },
  });
});

it('changes only the allocated cost and profit of a new sale under FIFO', async () => {
  await request(app.getHttpServer())
    .post('/api/v1/admin/policies/stock-cost/approval')
    .set(signedInAs({ userId: 9, role: 'ADMIN', isOwner: true }))
    .send({ expectedVersion: 0, settings: { method: 'FIFO' }, reason: 'Choose FIFO', isConfirmed: true })
    .expect(201);
  const sale = await addOrder(sequelize, [kit], {
    status: 'DELIVERED',
    created_at: at('2026-12-03'),
    delivered_at: at('2026-12-04'),
  });
  await stock('take', { type: 'order', id: sale.id });
  await add('finance.finance_order_review', {
    order_id: sale.id,
    version: 1,
    costs_reviewed: true,
    note: '-',
    actor_user_id: 9,
    items: JSON.stringify([{ orderItemId: sale.lineIds[0], unitCostVnd: null }]),
  });
  expect(await get('reports/business?from=2026-12-01&to=2026-12-31')).toMatchObject({
    current: { netRevenueVnd: 1_000_000, cogsVnd: 800_000, profitVnd: 200_000 },
  });
  expect(await get('reports/business?from=2026-10-01&to=2026-10-31')).toMatchObject({
    current: { netRevenueVnd: 1_000_000, cogsVnd: 900_000, profitVnd: 100_000 },
  });
});
