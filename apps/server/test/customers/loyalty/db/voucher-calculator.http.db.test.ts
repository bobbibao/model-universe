import { Sequelize } from 'sequelize-typescript';
import request from 'supertest';
import { afterAll, beforeAll, expect, it } from 'vitest';
import type { ICalculatorView } from '#modules/customers/loyalty/application/coupons/queries/calculate-voucher-limits/calculate-voucher-limits.query.js';
import type { ISimulatedCoupon } from '#modules/customers/loyalty/application/coupons/queries/simulate-coupon/simulate-coupon.query.js';
import { addProduct } from '#test/fakes/product-rows.js';
import { signedInAs } from '#test/support/fake-actor.resolver.js';
import { insertRow } from '#test/support/insert-row.js';
import { startApi } from '#test/support/test-apps.js';

const URL = '/api/v1/admin/coupons';

let app: Awaited<ReturnType<typeof startApi>>;
let sequelize: Sequelize;
beforeAll(async () => {
  app = await startApi();
  sequelize = app.get(Sequelize);
});
afterAll(() => app.close());

const get = (path: string) =>
  request(app.getHttpServer())
    .get(`${URL}/${path}`)
    .set(signedInAs({ userId: 1, role: 'ADMIN' }));

it('shows costs and profits only to people who manage loyalty', async () => {
  const http = request(app.getHttpServer());
  for (const path of ['calculator', 'ANY/simulation']) {
    await http.get(`${URL}/${path}`).expect(401);
    for (const role of ['USER', 'STAFF'] as const)
      await http
        .get(`${URL}/${path}`)
        .set(signedInAs({ userId: 1, role }))
        .expect(403);
  }
});

it('calculates from the amounts it gets', async () => {
  const calculate = async (query: string) => (await get(`calculator?${query}`).expect(200)).body as ICalculatorView;
  expect(await calculate('')).toEqual({ resaleCandidates: [], memberPrice: null, limits: null });
  expect(await calculate('buybackVnd=2075000&targetMemberVnd=900000')).toEqual({
    resaleCandidates: [{ sellingPriceVnd: 2_500_000, marginVnd: 425_000 }],
    memberPrice: { listPriceVnd: 1_000_000, memberPriceVnd: 900_000 },
    limits: null,
  });
  expect((await calculate('targetMemberVnd=900000&unitCostVnd=500000')).limits).toMatchObject({
    standardProfitVnd: 375_360,
    maximumDiscountVnd: 177_312,
  });
  for (const amount of ['0', '-1', '1.5', '1e5', '3000000000'])
    await get(`calculator?buybackVnd=${amount}`).expect(400);
});

it('tries a code on every product in stock, whatever its minimum order is', async () => {
  // 15% off leaves 326,480 of the standard profit of 375,360 VND (points set aside): enough, also with the best tier.
  await addProduct(sequelize, { sku: 'GOOD' });
  await addProduct(sequelize, { sku: 'THIN', import_price_vnd: 850_000 });
  await addProduct(sequelize, { sku: 'NO-COST', import_price_vnd: 0 });
  await addProduct(sequelize, { sku: 'SOLD-OUT', stock: 0 });
  const id = await insertRow(sequelize, 'loyalty.coupon', {
    code: 'TRY15',
    title: '-',
    discount_percent: 15,
    min_order_vnd: 5_000_000,
    start_date: new Date(),
    expiration_date: new Date(Date.now() + 86_400_000),
    created_at: new Date(),
    updated_at: new Date(),
  });

  const { body } = (await get('try15/simulation').expect(200)) as { body: ISimulatedCoupon };
  expect(body).toMatchObject({
    coupon: { id, code: 'TRY15', discountPercent: 15 },
    evaluated: 3,
    eligible: 1,
    stacking: 1,
    averageDiscountVnd: 150_000,
    discountVnd: 150_000,
    profitVnd: 326_480,
    profitLossBps: 1302,
    betterThanStandard: 1,
    isFitForCatalogue: false,
    samples: [{ sku: 'GOOD', priceVnd: 1_000_000, unitCostVnd: 500_000, isStacking: true }],
  });
  expect(Object.values(body.refusals).reduce((sum, count) => sum + count, 0)).toBe(2);
  await get('UNKNOWN/simulation').expect(404);
});
