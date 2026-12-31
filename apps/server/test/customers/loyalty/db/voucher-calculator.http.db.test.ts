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
  expect(await calculate('buybackVnd=2075000&targetMemberVnd=900000')).toMatchObject({
    resaleCandidates: [{ sellingPriceVnd: 2_500_000, marginVnd: 425_000 }],
    memberPrice: { listPriceVnd: 1_000_000, memberPriceVnd: 900_000 },
    limits: { voucherBuybackVnd: 700_000, standardProfitVnd: 175_360, maximumDiscountVnd: 136_192 },
  });
  for (const memberVnd of [99_999, 5_000_001])
    expect((await calculate(`targetMemberVnd=${memberVnd}`)).limits).toBeNull();
  for (const amount of ['0', '-1', '1.5', '1e5', '3000000000'])
    await get(`calculator?buybackVnd=${amount}`).expect(400);
});

it('tries a code on every product in stock, whatever its minimum order is', async () => {
  for (const importVnd of [600_000, 850_000, 0]) {
    await addProduct(sequelize, { sku: `KIT-${importVnd}`, price_vnd: 1_111_111, import_price_vnd: importVnd });
  }
  await addProduct(sequelize, { sku: 'PREMIUM', price_vnd: 6_000_000 });
  await addProduct(sequelize, { sku: 'SOLD-OUT', stock: 0 });
  const id = await insertRow(sequelize, 'loyalty.coupon', {
    code: 'TRY12',
    title: '-',
    discount_percent: 12,
    min_order_vnd: 5_000_000,
    start_date: new Date(),
    expiration_date: new Date(Date.now() + 86_400_000),
    created_at: new Date(),
    updated_at: new Date(),
  });

  const { body } = (await get('try12/simulation').expect(200)) as { body: ISimulatedCoupon };
  expect(body).toMatchObject({
    coupon: { id, code: 'TRY12', discountPercent: 12 },
    evaluated: 4,
    eligible: 3,
    stacking: 3,
    averageDiscountVnd: 133_333,
    discountVnd: 399_999,
    profitVnd: 3 * 150_898,
    profitLossBps: 1227,
    betterThanStandard: 3,
    isFitForCatalogue: true,
    samples: [600_000, 850_000, 0].map((importVnd) => ({
      sku: `KIT-${importVnd}`,
      priceVnd: 1_111_111,
      voucherBuybackVnd: 800_000,
      isStacking: true,
      profitVnd: 150_898,
    })),
    refusals: { MISSING_DATA: 1 },
  });
  const limits = await Promise.all(
    [600_000, 850_000].map(async (importVnd) => {
      const response = await get(`calculator?targetMemberVnd=1000000&sku=KIT-${importVnd}`).expect(200);
      return (response.body as ICalculatorView).limits;
    }),
  );
  expect(limits[0]).toEqual(limits[1]);
  expect(limits[0]).toMatchObject({ voucherBuybackVnd: 800_000, maximumDiscountVnd: 146_631 });
  await get('UNKNOWN/simulation').expect(404);
});
