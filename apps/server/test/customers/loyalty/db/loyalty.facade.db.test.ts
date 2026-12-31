import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { type ITransaction, type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { orderCompletedEvent } from '#events/orders.events.js';
import { PricingFacade } from '#modules/catalog/pricing/index.js';
import { ProductsFacade } from '#modules/catalog/products/index.js';
import { SettleCouponsOnOrderCompletedHandler } from '#modules/customers/loyalty/application/coupons/settle-coupons-on-order-completed.handler.js';
import { LoyaltyFacade } from '#modules/customers/loyalty/index.js';
import { addProduct } from '#test/fakes/product-rows.js';
import { insertRow } from '#test/support/insert-row.js';
import { startApi } from '#test/support/test-apps.js';

const CUSTOMER = 1;
const DIAMOND = 2;
const DAY_MS = 86_400_000;
const times = { created_at: new Date(), updated_at: new Date() };

let app: INestApplication;
let sequelize: Sequelize;
let loyalty: LoyaltyFacade;
let unitOfWork: IUnitOfWork;
/** The member price is 1,000,000 and the cost 800,000 VND: case TC09 of the voucher rules. */
let productId: number;
beforeAll(async () => {
  app = await startApi();
  sequelize = app.get(Sequelize);
  loyalty = app.get(LoyaltyFacade);
  unitOfWork = app.get<IUnitOfWork>(UNIT_OF_WORK);
  await sequelize.query(`INSERT INTO identity."user"
      (id, email, password_hash, first_name, last_name, created_at, updated_at)
    SELECT id, id || '@test.example', '-', 'Test', 'User', now(), now() FROM unnest(ARRAY[1, 2, 9]) id`);
  await insertRow(sequelize, 'loyalty.loyalty_ledger', {
    user_id: DIAMOND,
    actor_user_id: 9,
    source_reference: 'test-points',
    kind: 'earn',
    balance_delta: 0,
    lifetime_delta: 10_000,
    policy_version: 1,
    reason: 'Test',
    created_at: new Date(),
  });
  productId = await addProduct(sequelize, { price_vnd: 1_111_111, import_price_vnd: 800_000 });
});
afterAll(() => app.close());

let codes = 0;
const addCoupon = async (columns: Readonly<Record<string, unknown>> = {}) => {
  const code = `CODE${codes++}`;
  const id = await insertRow(sequelize, 'loyalty.coupon', {
    code,
    title: code,
    discount_percent: 10,
    start_date: new Date(Date.now() - DAY_MS),
    expiration_date: new Date(Date.now() + DAY_MS),
    ...times,
    ...columns,
  });
  return { id, code };
};
const addOrder = () =>
  insertRow(sequelize, 'orders."order"', {
    user_id: CUSTOMER,
    subtotal_vnd: 1,
    total_vnd: 1,
    recipient_name: '-',
    phone: '-',
    address: '-',
    city: '-',
    ...times,
  });
const useOf = async (code: string) => {
  const [row] = await sequelize.query(
    `SELECT usage_count, budget_used_vnd, reserved_order_id, reserved_hold_id, used_at IS NOT NULL AS is_used
       FROM loyalty.coupon WHERE code = :code`,
    { replacements: { code }, type: QueryTypes.SELECT },
  );
  return row;
};

const cart = async (
  codesOfCart: { couponCode?: string; freeshipCode?: string },
  customerUserId = CUSTOMER,
  id = productId,
) => {
  const item = (await app.get(ProductsFacade).findSaleItems([id])).get(id)!;
  const price = (await app.get(PricingFacade).salePrices([item])).get(id)!;
  return {
    customerUserId,
    lines: [{ item, price, quantity: 1 }],
    couponCode: null,
    freeshipCode: null,
    shippingFeeVnd: 45_000,
    ...codesOfCart,
  };
};
/** What checkout does: the benefits, its order, then the codes. */
const placeOrder = async (codesOfCart: { couponCode?: string; freeshipCode?: string }, customerUserId = CUSTOMER) => {
  const request = await cart(codesOfCart, customerUserId);
  const id = await addOrder();
  const used = await unitOfWork.run(async (transaction) => {
    const benefits = await loyalty.lock(request, transaction);
    await loyalty.reserve(benefits, { type: 'order', id }, transaction);
    return benefits;
  });
  return { holder: { type: 'order', id } as const, used };
};
const inTransaction = (work: (transaction: ITransaction) => Promise<void>) => unitOfWork.run(work);

describe('the benefits of a cart', () => {
  it('are the voucher and the rank benefit, both on the list price', async () => {
    const { code } = await addCoupon();
    const benefits = await loyalty.quote(await cart({ couponCode: ` ${code.toLowerCase()} ` }, DIAMOND));
    expect(benefits).toMatchObject({
      couponCode: code,
      voucherDiscountVnd: 111_111,
      voucherRefusal: null,
      rank: { code: 'MU-RANK06' },
      rankDiscountVnd: 22_222,
      discountVnd: 133_333,
      earnedPoints: 24,
      ruleVersion: 'v6.2',
      policyVersion: null,
      snapshot: {
        kind: 'v6.2',
        tier: 'DIAMOND',
        status: 'STACK_VALID',
        voucher: { couponCode: code, discountVnd: 111_111, approved: false },
        rank: { code: 'MU-RANK06', tier: 'DIAMOND', bps: 200, capVnd: 100_000, discountVnd: 22_222, refusal: null },
        freeship: null,
        discountVnd: 133_333,
        eligibleProductIds: [productId],
        internal: { standardProfitVnd: 172_000 },
      },
    });
  });

  it('quotes and locks the same voucher and rank regardless of import price and approved cost profile', async () => {
    const { code } = await addCoupon({ discount_percent: 12 });
    for (const importVnd of [600_000, 850_000]) {
      const id = await addProduct(sequelize, { price_vnd: 1_111_111, import_price_vnd: importVnd });
      if (importVnd === 850_000)
        await insertRow(sequelize, 'pricing.product_cost_profile', {
          product_id: id,
          version: 1,
          buy_in_vnd: 980_000,
          status: 'APPROVED',
          reason: 'Repair',
          proposed_by_user_id: 9,
          ...times,
        });
      const request = await cart({ couponCode: code }, DIAMOND, id);
      const quote = await loyalty.quote(request);
      expect(quote).toMatchObject({
        voucherDiscountVnd: 133_333,
        rankDiscountVnd: 22_222,
        snapshot: { internal: { standardProfitVnd: 172_000, plainProfitVnd: 150_898, stackProfitVnd: 129_796 } },
      });
      expect(await unitOfWork.run((transaction) => loyalty.lock(request, transaction))).toEqual(quote);
    }
  });

  it('are none without a code, whatever the tier', async () => {
    expect(await loyalty.quote(await cart({}, DIAMOND))).toMatchObject({ discountVnd: 0, rank: null, snapshot: null });
  });

  it('explain a refusal without the profit of the shop, and an order is refused', async () => {
    const { code } = await addCoupon({ discount_percent: 50 });
    const request = await cart({ couponCode: code });
    expect(await loyalty.quote(request)).toMatchObject({ discountVnd: 0, voucherRefusal: 'NOT_FOR_THIS_CART' });
    await expect(placeOrder({ couponCode: code })).rejects.toMatchObject({ reason: 'VOUCHER_NOT_ELIGIBLE' });
    expect(await useOf(code)).toMatchObject({ usage_count: 0 });
  });

  it('include shipping, paid by the shop, only when its order is large enough', async () => {
    const freeship = { benefit_type: 'freeship', discount_percent: 0, max_shipping_vnd: 30_000 };
    const { code } = await addCoupon(freeship);
    expect(await loyalty.quote(await cart({ freeshipCode: code }))).toMatchObject({ shippingDiscountVnd: 30_000 });
    const large = await addCoupon({ ...freeship, min_order_vnd: 2_000_000 });
    await expect(loyalty.quote(await cart({ freeshipCode: large.code }))).rejects.toMatchObject({
      reason: 'MINIMUM_ORDER',
    });
  });

  it('are refused for a product without a trusted price or a standard buyback, and for goods of a partner', async () => {
    const { code } = await addCoupon();
    const unverified = await addProduct(sequelize, { list_price_verified: false });
    const premium = await addProduct(sequelize, { price_vnd: 6_000_000 });
    const quote = async (id: number) => loyalty.quote(await cart({ couponCode: code }, CUSTOMER, id));
    expect(await quote(unverified)).toMatchObject({ discountVnd: 0, voucherRefusal: 'SKU_INELIGIBLE' });
    expect(await quote(premium)).toMatchObject({ discountVnd: 0, voucherRefusal: 'MISSING_DATA' });
    const request = await cart({ couponCode: code });
    const [line] = request.lines;
    await expect(
      loyalty.quote({ ...request, lines: [{ ...line!, item: { ...line!.item, partnerId: 3 } }] }),
    ).rejects.toMatchObject({ reason: 'BENEFIT_CONFLICT' });
  });

  it('refuse a price that changed after its approval', async () => {
    const { code } = await addCoupon();
    const id = await addProduct(sequelize);
    const approve = (listPriceVnd: number, version: number, status: string) =>
      insertRow(sequelize, 'pricing.product_price_approval', {
        product_id: id,
        version,
        list_price_vnd: listPriceVnd,
        proof: '-',
        status,
        reason: '-',
        proposed_by_user_id: 9,
        ...times,
      });
    await approve(1_000_000, 1, 'RETIRED');
    await approve(900_000, 2, 'APPROVED');
    expect(await loyalty.quote(await cart({ couponCode: code }, CUSTOMER, id))).toMatchObject({
      voucherRefusal: 'SKU_INELIGIBLE',
    });
  });

  it('of a code of the agent follow its own limits, without a rank benefit', async () => {
    const { code } = await addCoupon({ source: 'agent', discount_percent: 25 });
    expect(await loyalty.quote(await cart({ couponCode: code }, DIAMOND))).toMatchObject({
      voucherDiscountVnd: 277_777,
      rank: null,
      snapshot: { status: null, voucher: { approved: true }, internal: null },
    });
  });

  it('need a saved code, and only its owner uses a personal one', async () => {
    const drop = await addCoupon({ requires_claim: true });
    await expect(loyalty.quote(await cart({ couponCode: drop.code }))).rejects.toMatchObject({
      reason: 'VOUCHER_NOT_CLAIMED',
    });
    await insertRow(sequelize, 'loyalty.voucher_claim', {
      coupon_id: drop.id,
      user_id: CUSTOMER,
      created_at: new Date(),
    });
    expect(await loyalty.quote(await cart({ couponCode: drop.code }))).toMatchObject({ voucherDiscountVnd: 111_111 });
    const personal = await addCoupon({ owner_user_id: DIAMOND });
    for (const couponCode of [personal.code, 'NOT-A-CODE'])
      await expect(loyalty.quote(await cart({ couponCode }))).rejects.toMatchObject({ reason: 'COUPON_NOT_FOUND' });
  });
});

describe('the codes of an order', () => {
  it('count once and are given back when it is cancelled', async () => {
    const { code } = await addCoupon({ budget_vnd: 500_000 });
    const { holder, used } = await placeOrder({ couponCode: code }, DIAMOND);
    // The budget pays the voucher, not the rank benefit.
    expect(await useOf(code)).toMatchObject({ usage_count: 1, budget_used_vnd: 111_111, reserved_order_id: null });
    await inTransaction((transaction) => loyalty.release(used, holder, transaction));
    expect(await useOf(code)).toMatchObject({ usage_count: 0, budget_used_vnd: 0 });
  });

  it('are not used when the order fails', async () => {
    const { code } = await addCoupon();
    const request = await cart({ couponCode: code });
    const failed = inTransaction(async (transaction) => {
      const benefits = await loyalty.lock(request, transaction);
      await loyalty.reserve(benefits, { type: 'order', id: 1 }, transaction);
      throw new Error('No stock');
    });
    await expect(failed).rejects.toThrow('No stock');
    expect(await useOf(code)).toMatchObject({ usage_count: 0 });
  });

  it('go to one of two customers who take the last use together', async () => {
    const { code } = await addCoupon({ usage_limit: 1 });
    const results = await Promise.allSettled([
      placeOrder({ couponCode: code }),
      placeOrder({ couponCode: code }, DIAMOND),
    ]);
    expect(results.map(({ status }) => status).sort()).toEqual(['fulfilled', 'rejected']);
    expect(await useOf(code)).toMatchObject({ usage_count: 1 });
  });

  it('never cost more than the budget of the promotion', async () => {
    const { code } = await addCoupon({ budget_vnd: 200_000 });
    await placeOrder({ couponCode: code });
    await expect(placeOrder({ couponCode: code })).rejects.toMatchObject({ reason: 'VOUCHER_BUDGET' });
    expect(await useOf(code)).toMatchObject({ usage_count: 1, budget_used_vnd: 111_111 });
  });
});

describe('a reward of a member', () => {
  const reward = { source: 'loyalty', owner_user_id: CUSTOMER, usage_limit: 1 };

  it('is kept for one order, and used for good once the order is completed', async () => {
    const { code } = await addCoupon(reward);
    const { holder } = await placeOrder({ couponCode: code });
    expect(await useOf(code)).toMatchObject({ reserved_order_id: holder.id, usage_count: 0 });
    await expect(placeOrder({ couponCode: code })).rejects.toMatchObject({ reason: 'REWARD_UNAVAILABLE' });
    const completed = {
      ...orderCompletedEvent.of({ orderId: holder.id, customerUserId: CUSTOMER }),
      id: randomUUID(),
      occurredAt: new Date(),
    };
    const handler = app.get(SettleCouponsOnOrderCompletedHandler);
    await handler.handle(completed);
    await handler.handle(completed);
    expect(await useOf(code)).toMatchObject({ is_used: true, usage_count: 1, reserved_order_id: null });
    await expect(placeOrder({ couponCode: code })).rejects.toMatchObject({ reason: 'REWARD_UNAVAILABLE' });
  });

  it('moves with a hold to its order', async () => {
    const { code } = await addCoupon(reward);
    const request = await cart({ couponCode: code });
    const orderId = await addOrder();
    await inTransaction(async (transaction) => {
      const benefits = await loyalty.lock(request, transaction);
      await loyalty.reserve(benefits, { type: 'hold', id: 70 }, transaction);
      await loyalty.moveToOrder(benefits, 70, orderId, transaction);
    });
    expect(await useOf(code)).toMatchObject({ reserved_hold_id: null, reserved_order_id: orderId });
  });
});

describe('the voucher policy', () => {
  const strict = {
    keepPlainBps: 10_000,
    keepStackBps: 9000,
    minimumProfitVnd: 180_000,
    minimumMarginBps: 500,
    feeBps: 0,
    pointReserveVnd: 1120,
    pricingApproval: 'recorded',
  };
  let version = 0;
  const approve = (settings: object) =>
    insertRow(sequelize, 'policies.commerce_policy', {
      name: 'voucher',
      version: ++version,
      settings: JSON.stringify(settings),
      approved_by_user_id: 9,
      reason: 'Test',
      created_at: new Date(),
    });
  let couponCode: string;
  beforeEach(async () => {
    couponCode = (await addCoupon()).code;
  });

  it('of the latest approval decides, and the order remembers its version', async () => {
    await approve(strict);
    expect(await loyalty.quote(await cart({ couponCode }))).toMatchObject({
      voucherRefusal: 'NOT_FOR_THIS_CART',
      policyVersion: 1,
    });
  });

  it('applies the approved voucher amount by SKU until a lower member price returns it to the automatic range', async () => {
    await approve({ ...strict, minimumProfitVnd: 50_000, buybackBySkuVnd: { PREMIUM: 4_600_000 } });
    const id = await addProduct(sequelize, { sku: 'PREMIUM', price_vnd: 6_000_000 });
    const quote = async () => loyalty.quote(await cart({ couponCode }, CUSTOMER, id));
    expect(await quote()).toMatchObject({
      voucherRefusal: null,
      snapshot: { internal: { standardProfitVnd: 648_800 } },
    });
    await sequelize.query('UPDATE products.product SET price_vnd = 1111111 WHERE id = :id', { replacements: { id } });
    expect(await quote()).toMatchObject({
      voucherRefusal: null,
      snapshot: { internal: { standardProfitVnd: 172_000 } },
    });
  });

  it('never loosens the guard, even when somebody changed it by hand', async () => {
    await approve({ ...strict, keepPlainBps: 0, keepStackBps: 0, minimumProfitVnd: 0 });
    const loss = (await addCoupon({ discount_percent: 50 })).code;
    expect(await loyalty.quote(await cart({ couponCode: loss }))).toMatchObject({
      voucherRefusal: 'NOT_FOR_THIS_CART',
    });
    expect(await loyalty.quote(await cart({ couponCode }))).toMatchObject({ voucherDiscountVnd: 111_111 });
  });
});
