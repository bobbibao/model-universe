import { Sequelize } from 'sequelize-typescript';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { type ISalePrice, PricingFacade } from '#modules/catalog/pricing/index.js';
import { addProduct } from '#test/fakes/product-rows.js';
import { startApi } from '#test/support/test-apps.js';

const now = new Date('2026-12-23T03:00:00Z');
const hours = (count: number) => new Date(now.getTime() + count * 3_600_000);

let app: Awaited<ReturnType<typeof startApi>>;
let sequelize: Sequelize;
let pricing: PricingFacade;
beforeAll(async () => {
  app = await startApi();
  sequelize = app.get(Sequelize);
  pricing = app.get(PricingFacade);
});
afterAll(() => app.close());

const addItem = async () => ({
  id: await addProduct(sequelize),
  partnerId: null,
  listPriceVnd: 1_000_000,
  importPriceVnd: 500_000,
});
const addDiscount = (productId: number, percent: number, startsAt: Date, endsAt: Date, revokedAt: Date | null = null) =>
  sequelize.query(
    `INSERT INTO pricing.product_discount (product_id, percent, starts_at, ends_at, revoked_at, created_at, updated_at)
     VALUES (:productId, :percent, :startsAt, :endsAt, :revokedAt, now(), now())`,
    { replacements: { productId, percent, startsAt, endsAt, revokedAt } },
  );

it('counts only the discounts that run now', async () => {
  const [plain, discounted] = [await addItem(), await addItem()];
  await addDiscount(discounted.id, 10, hours(-1), hours(1));
  await addDiscount(discounted.id, 20, hours(-2), now);
  await addDiscount(discounted.id, 21, hours(1), hours(2));
  await addDiscount(discounted.id, 22, hours(-1), hours(1), hours(-0.5));
  const prices = await pricing.salePrices([plain, discounted], { now });
  expect(prices.get(plain.id)).toEqual({
    salePriceVnd: 1_000_000,
    discountPercent: 0,
    discountEndsAt: null,
    saleEventId: null,
  } satisfies ISalePrice);
  expect(prices.get(discounted.id)).toMatchObject({ salePriceVnd: 900_000, discountPercent: 10 });
});

it('sees the prices of the transaction it is part of', async () => {
  const item = await addItem();
  await app.get<IUnitOfWork>(UNIT_OF_WORK).run(async (transaction) => {
    const [price] = (await pricing.salePrices([item], { transaction, now })).values();
    expect(price).toMatchObject({ salePriceVnd: 1_000_000 });
  });
});

it('uses the cost profile only after its approval', async () => {
  const item = await addItem();
  const addProfile = (version: number, status: string) =>
    sequelize.query(
      `INSERT INTO pricing.product_cost_profile
         (product_id, version, buy_in_vnd, repair_vnd, status, reason, proposed_by_user_id, created_at, updated_at)
       VALUES (:id, :version, 600000, 10000, :status, 'Repair', 1, now(), now())`,
      { replacements: { id: item.id, version, status } },
    );
  await addProfile(1, 'DRAFT');
  expect((await pricing.unitCosts([item])).get(item.id)).toBe(500_000);
  await addProfile(2, 'APPROVED');
  expect((await pricing.unitCosts([item])).get(item.id)).toBe(610_000);
});
