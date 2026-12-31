import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { LoyaltyFacade } from '#modules/customers/loyalty/index.js';
import { addProduct } from '#test/fakes/product-rows.js';
import { signedInAs } from '#test/support/fake-actor.resolver.js';
import { insertRow } from '#test/support/insert-row.js';
import { startApi } from '#test/support/test-apps.js';

const URL = '/api/v1/vouchers';
const DAY_MS = 86_400_000;

interface IOption {
  readonly code: string;
  readonly refusal: string | null;
}

let app: Awaited<ReturnType<typeof startApi>>;
let sequelize: Sequelize;
/** The member price is 1,000,000 and the cost 800,000 VND: case TC09 of the voucher rules. */
let productId: number;
let userId = 100;
const addUser = (id: number) =>
  sequelize.query(
    `INSERT INTO identity."user" (id, email, password_hash, first_name, last_name, created_at, updated_at)
     VALUES (:id, :id || '@test.example', '-', 'Test', 'User', now(), now())`,
    { replacements: { id } },
  );
beforeAll(async () => {
  app = await startApi();
  sequelize = app.get(Sequelize);
  await addUser(1);
  productId = await addProduct(sequelize, { price_vnd: 1_111_111, import_price_vnd: 800_000 });
});
afterAll(() => app.close());
beforeEach(async () => {
  await sequelize.query('DELETE FROM loyalty.voucher_claim');
  await sequelize.query(`DELETE FROM loyalty.coupon WHERE source <> 'loyalty'`);
  await addUser(++userId);
});

const member = (id = userId) => signedInAs({ userId: id, role: 'USER' });
const http = () => request(app.getHttpServer());
const wallet = async (actor = member()) =>
  (await http().get(URL).set(actor).expect(200)).body as { memberCode: string | null; vouchers: IOption[] };
const codesOf = async (actor = member()) => (await wallet(actor)).vouchers.map(({ code }) => code);
const compare = async (cart: object = {}, actor = member()) => {
  const items = [{ productId, quantity: 1 }];
  const { body } = await http()
    .post(`${URL}/evaluate`)
    .set(actor)
    .send({ items, ...cart })
    .expect(200);
  return body as { options: IOption[] } & Record<string, unknown>;
};
const addCoupon = (code: string, columns: Readonly<Record<string, unknown>> = {}) =>
  insertRow(sequelize, 'loyalty.coupon', {
    code,
    title: code,
    discount_percent: 5,
    start_date: new Date(Date.now() - DAY_MS),
    expiration_date: new Date(Date.now() + DAY_MS),
    is_public: true,
    created_at: new Date(),
    updated_at: new Date(),
    ...columns,
  });
const addTemplate = (columns: object = {}) =>
  addCoupon('TEMPLATE', { kind: 'member_template', is_public: false, discount_percent: 10, ...columns });
const memberCodes = () =>
  sequelize.query(
    `SELECT code, is_active, discount_percent, usage_count, usage_limit FROM loyalty.coupon
     WHERE owner_user_id = :userId AND kind = 'member' ORDER BY code`,
    { replacements: { userId }, type: QueryTypes.SELECT },
  );

it('needs a signed-in user', async () => {
  await http().get(URL).expect(401);
  await http().post(`${URL}/evaluate`).send({ items: [] }).expect(401);
});

describe('the member code', () => {
  it('is given once to a customer, also when two pages ask at once', async () => {
    await addTemplate();
    await Promise.all([wallet(), wallet(), compare()]);
    const code = `MEMBER-${userId}`;
    expect(await wallet()).toMatchObject({ memberCode: code, vouchers: [{ code, isPersonal: true, usesLeft: null }] });
    expect(await memberCodes()).toEqual([
      { code, is_active: true, discount_percent: 10, usage_count: 0, usage_limit: null },
    ]);
  });

  it('follows the member offer, keeps its use and replaces older member codes', async () => {
    const template = await addTemplate();
    await addCoupon('MEMBER-OLD', { kind: 'member', source: 'member', owner_user_id: userId });
    await wallet();
    const code = `MEMBER-${userId}`;
    await sequelize.query('UPDATE loyalty.coupon SET usage_count = 3 WHERE code = :code', { replacements: { code } });
    await sequelize.query('UPDATE loyalty.coupon SET discount_percent = 12 WHERE id = :template', {
      replacements: { template },
    });
    expect(await codesOf()).toEqual([code]);
    expect(await memberCodes()).toMatchObject([
      { code, is_active: true, discount_percent: 12, usage_count: 3 },
      { code: 'MEMBER-OLD', is_active: false },
    ]);
    await sequelize.query('UPDATE loyalty.coupon SET is_active = false WHERE id = :template', {
      replacements: { template },
    });
    expect(await wallet()).toMatchObject({ memberCode: null, vouchers: [] });
  });

  it('is not for the people of the shop', async () => {
    await addTemplate();
    expect(await wallet(signedInAs({ userId, role: 'STAFF' }))).toMatchObject({ memberCode: null, vouchers: [] });
    expect(await memberCodes()).toEqual([]);
  });
});

it('shows own, saved and public codes that still work, with their terms', async () => {
  await addCoupon('PUBLIC', {
    eligible_skus: JSON.stringify(['GONE']),
    usage_limit: 5,
    usage_count: 2,
    expiration_date: new Date(Date.now() + 2 * DAY_MS),
  });
  await addCoupon('OWN', { owner_user_id: userId, is_public: false });
  await addCoupon('OF-OTHERS', { owner_user_id: 1, is_public: false });
  await addCoupon('HIDDEN', { is_public: false });
  await addCoupon('USED-UP', { usage_limit: 1, usage_count: 1 });
  await addCoupon('NO-BUDGET', { budget_vnd: 10, budget_used_vnd: 10 });
  await addCoupon('STOPPED', { is_active: false });
  await addCoupon('LATER', { start_date: new Date(Date.now() + DAY_MS / 2) });
  await addCoupon('NOT-SAVED', { requires_claim: true });
  const saved = await addCoupon('SAVED', { requires_claim: true });
  await http().post(`/api/v1/promotions/vouchers/${saved}/claim`).set(member()).expect(200);

  const { vouchers } = await wallet();
  expect(vouchers).toMatchObject([
    { code: 'OWN', isPersonal: true, onlyProducts: null },
    { code: 'SAVED', isClaimRequired: true },
    { code: 'PUBLIC', isPersonal: false, usesLeft: 3, onlyProducts: { items: [], more: 0 } },
  ]);
});

describe('comparing the codes for a cart', () => {
  it('gives what the cart gives for the same code and proposes the best of each kind', async () => {
    await addCoupon('SMALL', { discount_percent: 2 });
    await addCoupon('MOST', { discount_percent: 5, max_discount_vnd: 30_000 });
    await addCoupon('TOO-MUCH', { discount_percent: 25 });
    await addCoupon('SHIP', { benefit_type: 'freeship', discount_percent: 0, max_shipping_vnd: 1000 });
    const { options, ...comparison } = await compare({ shippingFeeVnd: 20_000 });
    expect(comparison).toMatchObject({ bestCode: 'MOST', bestFreeshipCode: 'SHIP', unpricedProductIds: [] });
    const optionOf = (code: string) => options.find((option) => option.code === code);
    expect(optionOf('SMALL')).toMatchObject({ refusal: null, discountVnd: 22_222 });
    expect(optionOf('MOST')).toMatchObject({ refusal: null, discountVnd: 30_000 });
    expect(optionOf('TOO-MUCH')).toMatchObject({ refusal: 'NOT_FOR_THIS_CART', discountVnd: 0 });
    expect(optionOf('SHIP')).toMatchObject({ refusal: null, discountVnd: 1000 });
    expect(JSON.stringify(options)).not.toMatch(/profit|cost/i);
  });

  it('says why a code does nothing', async () => {
    await addCoupon('MINIMUM', { min_order_vnd: 2_000_000 });
    await addCoupon('GOLD-ONLY', { min_tier: 'GOLD' });
    await addCoupon('BASKET', { cart_type: 'basket' });
    await addCoupon('OTHER-GOODS', { eligible_skus: JSON.stringify(['GONE']) });
    await addCoupon('SHIP', { benefit_type: 'freeship', discount_percent: 0, max_shipping_vnd: 1000 });
    await addCoupon('LOW-BUDGET', { budget_vnd: 10 });
    const { options, bestCode } = await compare();
    expect(Object.fromEntries(options.map(({ code, refusal }) => [code, refusal]))).toEqual({
      MINIMUM: 'MINIMUM_ORDER',
      'GOLD-ONLY': 'VOUCHER_TIER',
      BASKET: 'CART_TYPE',
      'OTHER-GOODS': 'SKU_INELIGIBLE',
      SHIP: 'NO_SHIPPING_FEE',
      'LOW-BUDGET': 'VOUCHER_BUDGET',
    });
    expect(options.find(({ code }) => code === 'MINIMUM')).toMatchObject({ missingVnd: 888_889 });
    expect(bestCode).toBeNull();
  });

  it('adds the typed codes for everybody, never one of another member', async () => {
    await addCoupon('TYPED', { is_public: false });
    await addCoupon('OF-OTHERS', { is_public: false, owner_user_id: 1 });
    await addCoupon('NOT-SAVED', { is_public: false, requires_claim: true });
    await addTemplate({ is_active: false });
    const { options } = await compare({ codes: [' typed ', 'OF-OTHERS', 'NOT-SAVED', 'TEMPLATE', 'NOTHING'] });
    expect(options.map(({ code }) => code)).toEqual(['TYPED']);
  });

  it('names only goods missing a voucher buyback and ignores what cannot be bought', async () => {
    await addCoupon('ANY');
    const costless = await addProduct(sequelize, { price_vnd: 1_111_111, import_price_vnd: 0 });
    expect(await compare({ items: [{ productId: costless, quantity: 1 }] })).toMatchObject({
      bestCode: 'ANY',
      unpricedProductIds: [],
    });
    const premium = await addProduct(sequelize, { price_vnd: 6_000_000 });
    const items = [productId, costless, premium].map((id) => ({ productId: id, quantity: 1 }));
    expect(await compare({ items })).toMatchObject({
      unpricedProductIds: [premium],
      options: [{ refusal: 'MISSING_DATA' }],
    });
    expect(await compare({ items: [{ productId, quantity: 999 }] })).toMatchObject({
      options: [{ refusal: 'BENEFIT_CONFLICT' }],
    });
  });

  it('proposes nothing an order would refuse', async () => {
    await addTemplate();
    await addCoupon('GUARDED', { discount_percent: 8 });
    const { options } = await compare();
    const loyalty = app.get(LoyaltyFacade);
    const item = {
      id: productId,
      sku: `SKU-${productId}`,
      partnerId: null,
      listPriceVnd: 1_111_111,
      sellingPriceVnd: 1_000_000,
      importPriceVnd: 800_000,
    };
    const lines = [{ item, price: { salePriceVnd: 1_111_111, saleEventId: null }, quantity: 1 }];
    for (const { code, ...option } of options) {
      const quote = await loyalty.quote({
        customerUserId: userId,
        lines,
        couponCode: code,
        freeshipCode: null,
        shippingFeeVnd: 0,
      });
      expect({ code, refusal: quote.voucherRefusal, discountVnd: quote.voucherDiscountVnd }).toEqual({
        code,
        refusal: option.refusal,
        discountVnd: (option as unknown as { discountVnd: number }).discountVnd,
      });
    }
    expect(options).toHaveLength(2);
  });
});
