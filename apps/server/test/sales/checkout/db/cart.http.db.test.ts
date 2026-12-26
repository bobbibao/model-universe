import type { INestApplication } from '@nestjs/common';
import { Sequelize } from 'sequelize-typescript';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { afterAll, beforeAll, expect, it } from 'vitest';
import type { IActor } from '#platform/auth/actor.interface.js';
import type { ICartView } from '#modules/sales/checkout/application/cart/queries/quote-cart/quote-cart.query.js';
import { addProduct } from '#test/fakes/product-rows.js';
import { signedInAs } from '#test/support/fake-actor.resolver.js';
import { insertRow } from '#test/support/insert-row.js';
import { startApi } from '#test/support/test-apps.js';

const DAY_MS = 86_400_000;
const customer: IActor = { userId: 1, role: 'USER' };
let app: INestApplication<App>;
let ids: Record<'plain' | 'dear' | 'discounted' | 'hidden' | 'soldOut', number>;

beforeAll(async () => {
  app = await startApi();
  const sequelize = app.get(Sequelize);
  await sequelize.query(`INSERT INTO identity."user"
      (id, email, password_hash, first_name, last_name, created_at, updated_at)
    VALUES (1, 'lan@test.example', '-', 'Lan', 'Trần', now(), now())`);
  ids = {
    plain: await addProduct(sequelize, { price_vnd: 1_111_111, import_price_vnd: 800_000 }),
    dear: await addProduct(sequelize, { price_vnd: 60_000_000 }),
    discounted: await addProduct(sequelize, {}),
    hidden: await addProduct(sequelize, { is_archived: true }),
    soldOut: await addProduct(sequelize, { stock: 0 }),
  };
  const times = { created_at: new Date(), updated_at: new Date() };
  const running = { starts_at: new Date(Date.now() - DAY_MS), ends_at: new Date(Date.now() + DAY_MS) };
  await insertRow(sequelize, 'pricing.product_discount', {
    product_id: ids.discounted,
    percent: 10,
    ...running,
    ...times,
  });
  await insertRow(sequelize, 'loyalty.coupon', {
    code: 'TET10',
    title: 'Tết',
    discount_percent: 10,
    start_date: running.starts_at,
    expiration_date: running.ends_at,
    ...times,
  });
});
afterAll(() => app.close());

const quote = async (body: object, { actor, status = 200 }: { actor?: IActor; status?: number } = {}) =>
  (
    await request(app.getHttpServer())
      .post('/api/v1/cart/quote')
      .set(actor ? signedInAs(actor) : {})
      .send(body)
      .expect(status)
  ).body as ICartView;

it('prices a cart for a guest, without what the goods cost the shop', async () => {
  const items = [
    { productId: ids.discounted, quantity: 1 },
    { productId: ids.plain, quantity: 1 },
    { productId: ids.discounted, quantity: 1 },
  ];
  const cart = await quote({ items });
  expect(cart).toMatchObject({
    lines: [
      {
        status: 'OK',
        quantity: 2,
        lineTotalVnd: 1_800_000,
        product: { listPriceVnd: 1_000_000, salePriceVnd: 900_000 },
      },
      { status: 'OK', quantity: 1, lineTotalVnd: 1_111_111 },
    ],
    subtotalVnd: 2_911_111,
    totalVnd: 2_911_111,
    itemCount: 3,
    hasIssues: false,
    earnedPoints: 72,
  });
  expect(cart.quote?.id).toMatch(/^\d+\.[\w-]+\.[\w-]+$/);
  expect(JSON.stringify(cart)).not.toMatch(/import|cost|snapshot|profit/i);
});

it('names what cannot be bought and quotes nothing then', async () => {
  const items = [ids.hidden, ids.soldOut, 999_999, ids.plain].map((productId) => ({ productId, quantity: 6 }));
  const cart = await quote({ items });
  expect(cart.lines.map(({ status, availableStock }) => [status, availableStock])).toEqual([
    ['UNAVAILABLE', 0],
    ['OUT_OF_STOCK', 0],
    ['UNAVAILABLE', 0],
    ['INSUFFICIENT_STOCK', 5],
  ]);
  expect(cart).toMatchObject({ quote: null, hasIssues: true, totalVnd: 0 });
});

it('takes a code off for a signed-in customer only', async () => {
  const body = { items: [{ productId: ids.plain, quantity: 1 }], couponCode: ' tet10 ' };
  await quote(body, { status: 401 });
  const cart = await quote(body, { actor: customer });
  expect(cart.couponCode).toBe('TET10');
  expect(cart.voucherDiscountVnd).toBeGreaterThan(0);
  expect(cart.totalVnd).toBe(1_111_111 - cart.discountVnd);
});

it('refuses quantities and carts nobody can order', async () => {
  const line = { productId: ids.plain, quantity: 1 };
  for (const items of [[{ ...line, quantity: 0 }], [{ ...line, quantity: 1000 }], Array(101).fill(line), 'all'])
    await quote({ items }, { status: 400 });
});

it('names the deposit: a tenth of the goods, at least the fee, and what a courier may not collect', async () => {
  const items = [{ productId: ids.plain, quantity: 1 }];
  expect(await quote({ items })).toMatchObject({ depositVnd: 111_112, isOnlinePayment: false });
  expect(await quote({ items, shippingFeeVnd: 150_000 })).toMatchObject({ depositVnd: 150_000 });
  const dear = [{ productId: ids.dear, quantity: 1 }];
  expect(await quote({ items: dear })).toMatchObject({ depositVnd: 6_000_000 });
  // A courier collects at most 50 million.
  expect(await quote({ items: dear, isCourierDelivery: true })).toMatchObject({ depositVnd: 10_000_000 });
});
