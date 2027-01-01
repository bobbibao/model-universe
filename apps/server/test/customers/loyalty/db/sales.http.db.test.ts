import { randomUUID } from 'node:crypto';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { PricingFacade } from '#modules/catalog/pricing/index.js';
import { ProductsFacade } from '#modules/catalog/products/index.js';
import { LoyaltyFacade } from '#modules/customers/loyalty/index.js';
import { addProduct } from '#test/fakes/product-rows.js';
import { signedInAs } from '#test/support/fake-actor.resolver.js';
import { insertRow } from '#test/support/insert-row.js';
import { startApi } from '#test/support/test-apps.js';

const ADMIN = '/api/v1/admin/sales';
const SHOP = '/api/v1/sales';
const DAY_MS = 86_400_000;
const fromNow = (days: number) => new Date(Date.now() + days * DAY_MS);

interface ICampaign {
  readonly id: number;
  readonly products: readonly object[];
}
interface IEvent {
  readonly id: number;
  readonly products: readonly { readonly id: number }[];
}

let app: Awaited<ReturnType<typeof startApi>>;
let sequelize: Sequelize;
let productId: number;
beforeAll(async () => {
  app = await startApi();
  sequelize = app.get(Sequelize);
  await sequelize.query(
    `INSERT INTO identity."user" (id, email, password_hash, first_name, last_name, created_at, updated_at)
     VALUES (1, 'admin@test.example', '-', 'Test', 'User', now(), now())`,
  );
});
afterAll(() => app.close());
beforeEach(async () => {
  await sequelize.query('DELETE FROM loyalty.sale_campaign');
  await sequelize.query('UPDATE products.product SET stock = 0');
  productId = await addProduct(sequelize, { import_price_vnd: 100_000 });
});

const http = () => request(app.getHttpServer());
const admin = signedInAs({ userId: 1, role: 'ADMIN' });
const plan = (changes: object = {}) => ({
  requestKey: randomUUID(),
  title: 'Giáng sinh',
  percent: 20,
  startsAt: fromNow(-1).toISOString(),
  endsAt: fromNow(1).toISOString(),
  productIds: [productId],
  ...changes,
});
const post = (body: object) => http().post(ADMIN).set(admin).send(body);
const start = async (changes?: object) => (await post(plan(changes)).expect(200)).body as ICampaign;
const cancel = (id: number) => http().post(`${ADMIN}/${id}/cancel`).set(admin);
const events = async () => (await http().get(SHOP).expect(200)).body as IEvent[];
const eventOf = async (id: number) => (await http().get(`${SHOP}/${id}`).expect(200)).body as object;
const priceNow = async (id = productId) => {
  const items = await app.get(ProductsFacade).findSaleItems([id]);
  return (await app.get(PricingFacade).salePrices([...items.values()])).get(id)?.salePriceVnd;
};
const count = async (table: string) => {
  const [row] = await sequelize.query<{ count: number }>(`SELECT count(*)::int FROM ${table}`, {
    type: QueryTypes.SELECT,
  });
  return row?.count;
};

it('lets everybody see sales and only admins manage them', async () => {
  await http().get(SHOP).expect(200);
  const calls = [
    () => http().get(ADMIN),
    () => http().get(`${ADMIN}/candidates`),
    () => http().post(ADMIN).send(plan()),
    () => http().put(`${ADMIN}/weekly-rule`).send({}),
    () => http().post(`${ADMIN}/1/cancel`),
  ];
  for (const call of calls) {
    await call().expect(401);
    for (const role of ['USER', 'STAFF'] as const)
      await call()
        .set(signedInAs({ userId: 1, role }))
        .expect(403);
  }
});

describe('a sale', () => {
  it('changes the price at once, shows no cost, and ends when it is cancelled', async () => {
    const { id } = await start();
    expect(await priceNow()).toBe(800_000);
    const shown = await events();
    expect(shown).toMatchObject([
      { id, status: 'running', maximumPercent: 20, products: [{ id: productId, salePriceVnd: 800_000 }] },
    ]);
    expect(JSON.stringify(shown)).not.toMatch(/cost/i);

    await cancel(id).expect(200);
    await cancel(id).expect(200);
    expect(await priceNow()).toBe(1_000_000);
    expect(await events()).toEqual([]);
    expect(await eventOf(id)).toMatchObject({ status: 'ended', products: [] });
    const actions = await sequelize.query(
      `SELECT action FROM audit.audit_event WHERE entity_type = 'sale_campaign' AND entity_id = :id ORDER BY id`,
      { replacements: { id: String(id) }, type: QueryTypes.SELECT },
    );
    expect(actions).toEqual([{ action: 'loyalty.startSaleCampaign' }, { action: 'loyalty.cancelSaleCampaign' }]);
  });

  it('starts once for the same request, also when it is sent twice at once', async () => {
    const body = plan();
    const discounts = await count('pricing.product_discount');
    const answers = await Promise.all([post(body), post(body)]);
    expect(answers.map(({ status }) => status)).toEqual([200, 200]);
    await post(body).expect(200);
    expect(new Set(answers.map((answer) => (answer.body as ICampaign).id)).size).toBe(1);
    expect(await count('pricing.product_discount')).toBe((discounts ?? 0) + 1);
    expect((await post({ ...body, percent: 10 }).expect(409)).body).toMatchObject({ reason: 'REQUEST_KEY_REUSED' });
  });

  it('takes all of the goods or none', async () => {
    const soldOut = await addProduct(sequelize, { stock: 0 });
    const costly = await addProduct(sequelize, { import_price_vnd: 850_000 });
    const hidden = await addProduct(sequelize, { is_archived: true });
    const discounts = await count('pricing.product_discount');
    for (const [other, reason] of [
      [soldOut, 'SALE_PRODUCT_UNAVAILABLE'],
      [hidden, 'SALE_PRODUCT_UNAVAILABLE'],
      [999_999, 'SALE_PRODUCT_UNAVAILABLE'],
      [costly, 'SALE_BELOW_PROFIT_FLOOR'],
    ] as const)
      expect((await post(plan({ productIds: [productId, other] })).expect(409)).body).toMatchObject({ reason });
    await post(plan({ percent: 26 })).expect(400);
    await post(plan({ endsAt: fromNow(-0.5).toISOString() })).expect(400);
    expect(await count('loyalty.sale_campaign')).toBe(0);
    expect(await count('pricing.product_discount')).toBe(discounts);
  });

  it('is announced before it starts, without its price', async () => {
    const { id } = await start({ startsAt: fromNow(1).toISOString(), endsAt: fromNow(2).toISOString() });
    expect(await events()).toEqual([]);
    expect(await eventOf(id)).toMatchObject({
      status: 'upcoming',
      products: [{ id: productId, discountPercent: 20, salePriceVnd: 1_000_000 }],
    });
  });

  it('drops a product whose cost no longer allows the price', async () => {
    await start();
    await sequelize.query('UPDATE products.product SET import_price_vnd = 850000 WHERE id = :productId', {
      replacements: { productId },
    });
    expect(await priceNow()).toBe(1_000_000);
    expect(await events()).toEqual([]);
  });

  it('answers 404 for an unknown sale', async () => {
    await http().get(`${SHOP}/999999`).expect(404);
    await cancel(999_999).expect(404);
  });
});

it('lists what can be on sale, the oldest first', async () => {
  const old = await addProduct(sequelize, { created_at: fromNow(-90), import_price_vnd: 850_000 });
  await start();
  const { body } = await http().get(`${ADMIN}/candidates`).set(admin).expect(200);
  expect(body).toMatchObject([
    { productId: old, ageDays: 90, discountPercent: 0 },
    { productId, ageDays: 0, discountPercent: 20, maximumPercent: 25, unitCostVnd: 100_000 },
  ]);
});

describe('the weekly sale', () => {
  const rule = { enabled: true, minAgeDays: 60, productLimit: 1, maxPercent: 25 };
  const saveRule = (changes: object = {}) =>
    http()
      .put(`${ADMIN}/weekly-rule`)
      .set(admin)
      .send({ ...rule, ...changes });
  const run = () => app.get(LoyaltyFacade).runWeeklySale();
  const overview = async () =>
    (await http().get(ADMIN).set(admin).expect(200)).body as { campaigns: ICampaign[]; weeklyRule: object };

  it('is off until an admin turns it on', async () => {
    await run();
    expect(await overview()).toMatchObject({
      ...{ campaigns: [], weeklyRule: { ...rule, enabled: false, productLimit: 12 } },
      shopUrl: 'https://shop.example',
    });
    await saveRule({ maxPercent: 26 }).expect(400);
    await saveRule().expect(200);
    await saveRule({ productLimit: 2 }).expect(200);
    expect((await overview()).weeklyRule).toEqual({ ...rule, productLimit: 2 });
  });

  it('runs once a week, whichever worker comes first, with the oldest goods', async () => {
    const old = await addProduct(sequelize, { created_at: fromNow(-130), import_price_vnd: 100_000 });
    const receivedAgain = await addProduct(sequelize, { created_at: fromNow(-300), import_price_vnd: 100_000 });
    const times = { created_at: new Date(), updated_at: new Date() };
    const supplierId = await insertRow(sequelize, 'inventory.supplier', { name: 'Bandai', ...times });
    const receipt = { supplier_id: supplierId, created_by_user_id: 1, ...times };
    await insertRow(sequelize, 'inventory.stock_import_item', {
      stock_import_id: await insertRow(sequelize, 'inventory.stock_import', receipt),
      product_id: receivedAgain,
      quantity: 1,
      import_price_vnd: 1,
      ...times,
    });
    await saveRule().expect(200);
    await Promise.all([run(), run()]);
    await run();
    const { campaigns } = await overview();
    expect(campaigns).toMatchObject([{ kind: 'weekly', products: [{ id: old, percent: 25 }] }]);
    expect(await priceNow(old)).toBe(750_000);
    expect(await priceNow(receivedAgain)).toBe(1_000_000);
  });

  it('does not try again in a week that had nothing to offer', async () => {
    await saveRule().expect(200);
    await run();
    await addProduct(sequelize, { created_at: fromNow(-130), import_price_vnd: 100_000 });
    await run();
    expect((await overview()).campaigns).toMatchObject([{ kind: 'weekly', products: [] }]);
  });
});
