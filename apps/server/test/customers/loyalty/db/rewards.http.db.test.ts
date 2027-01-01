import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { LoyaltyFacade } from '#modules/customers/loyalty/index.js';
import { addProduct } from '#test/fakes/product-rows.js';
import { signedInAs } from '#test/support/fake-actor.resolver.js';
import { insertRow } from '#test/support/insert-row.js';
import { startApi } from '#test/support/test-apps.js';

const URL = '/api/v1/loyalty';
const ADMIN_URL = '/api/v1/admin/loyalty';
const ADMIN_ID = 1;
const admin = signedInAs({ userId: ADMIN_ID, role: 'ADMIN' });
const staff = signedInAs({ userId: 2, role: 'STAFF' });
const DAY_MS = 86_400_000;
const delivery = { shipping: { recipientName: 'An', phone: '0901234567', address: '12 Lê Lợi', city: 'Huế' } };

let app: Awaited<ReturnType<typeof startApi>>;
let sequelize: Sequelize;
let userId = 100;
let sequence = 0;
const addUser = (id: number, isActive = true) =>
  sequelize.query(
    `INSERT INTO identity."user" (id, email, password_hash, first_name, last_name, is_active, created_at, updated_at)
     VALUES (:id, :id || '@test.example', '-', 'Test', 'User', :isActive, now(), now())`,
    { replacements: { id, isActive } },
  );
beforeAll(async () => {
  app = await startApi();
  sequelize = app.get(Sequelize);
  await addUser(ADMIN_ID);
});
afterAll(() => app.close());
beforeEach(() => addUser(++userId));

const http = () => request(app.getHttpServer());
const member = (id = userId) => signedInAs({ userId: id, role: 'USER' });
const select = <T extends object>(sql: string, replacements: Record<string, unknown> = {}) =>
  sequelize.query<T>(sql, { replacements: { userId, ...replacements }, type: QueryTypes.SELECT });
const approvePolicy = () =>
  insertRow(sequelize, 'policies.commerce_policy', {
    name: 'loyalty',
    version: 1,
    settings: JSON.stringify({ returnControlDays: 7, voucherExpiryDays: 30 }),
    reason: '-',
    approved_by_user_id: ADMIN_ID,
    created_at: new Date(Date.now() - 20 * DAY_MS),
  });
const adjust = (body: object = {}) =>
  http()
    .post(`${ADMIN_URL}/adjustments`)
    .set(admin)
    .send({ userId, pointsDelta: 100, reason: 'Test', requestKey: `adjust-${sequence++}`, ...body });
const redeem = (body: object = {}) =>
  http()
    .post(`${URL}/redeem`)
    .set(member())
    .send({ rewardKey: 'fixed-60', requestKey: `redeem-${sequence++}`, ...body });
const balance = async () =>
  (
    await select<{ points: number }>(
      'SELECT coalesce(sum(balance_delta), 0)::int AS points FROM loyalty.loyalty_ledger WHERE user_id = :userId',
    )
  )[0]?.points;
const coupons = () =>
  select<Record<string, unknown>>('SELECT * FROM loyalty.coupon WHERE owner_user_id = :userId ORDER BY id');
const productOf = async (id: number) =>
  (await select<{ stock: number; sold: number }>('SELECT stock, sold FROM products.product WHERE id = :id', { id }))[0];
const addGift = async (columns: Readonly<Record<string, unknown>> = {}) => {
  const productId = await addProduct(sequelize, { stock: 1, ...columns });
  const { body } = await http()
    .post(`${ADMIN_URL}/gifts`)
    .set(admin)
    .send({ productId, pointsCost: 40, titleEn: 'Gift', titleVi: 'Quà' })
    .expect(201);
  return { productId, rewardKey: `gift-${(body as { id: number }).id}` };
};

describe('access', () => {
  it('needs somebody signed in, and an admin for the admin routes', async () => {
    await http().get(URL).expect(401);
    await http().post(`${URL}/redeem`).send({}).expect(401);
    await http().post(`${URL}/gifts/1/delivery`).send({}).expect(401);
    await http().get(ADMIN_URL).expect(401);
    for (const path of ['gifts', 'gifts/1/fulfill', 'adjustments', 'catch-up']) {
      await http().post(`${ADMIN_URL}/${path}`).send({}).expect(401);
      for (const actor of [member(), staff]) await http().post(`${ADMIN_URL}/${path}`).set(actor).send({}).expect(403);
    }
    for (const actor of [member(), staff]) await http().get(ADMIN_URL).set(actor).expect(403);
  });
});

describe('before the owner approved the loyalty policy', () => {
  it('nobody spends, corrects or catches up points', async () => {
    for (const response of [
      await redeem(),
      await adjust(),
      await http().post(`${ADMIN_URL}/catch-up`).set(admin).send({ reason: 'Test', confirm: true }),
    ])
      expect([response.status, response.body]).toMatchObject([409, { reason: 'POLICY_APPROVAL_REQUIRED' }]);
    const { body } = await http().get(URL).set(member()).expect(200);
    expect(body).toMatchObject({ active: false, policyVersion: null });
  });
});

describe('with an approved policy', () => {
  beforeAll(() => approvePolicy());

  it('corrects points once per request key and keeps the tier', async () => {
    const requestKey = 'same-adjustment';
    await Promise.all([adjust({ requestKey }).expect(200), adjust({ requestKey }).expect(200)]);
    await adjust({ requestKey, pointsDelta: 1 }).expect(409);
    await adjust({ pointsDelta: 0 }).expect(400);
    await adjust({ userId: 999_999 }).expect(400);
    await addUser(userId + 1000, false);
    await adjust({ userId: userId + 1000 }).expect(400);
    await adjust({ pointsDelta: -30 }).expect(200);
    const { body } = await http().get(URL).set(member()).expect(200);
    expect(body).toMatchObject({ balances: { available: 70, lifetime: 0, used: 0, tier: { name: 'MEMBER' } } });
    expect(JSON.stringify(body)).not.toContain('actorUserId');
    const audit = await select(`SELECT id FROM audit.audit_event
      WHERE action = 'loyalty.adjustPoints' AND entity_id = :userId::text`);
    expect(audit).toHaveLength(2);
  });

  it('gives a voucher that only the member can use, and only once', async () => {
    await adjust();
    const requestKey = 'same-redemption';
    const [first, second] = await Promise.all([redeem({ requestKey }), redeem({ requestKey })]);
    expect([first.status, second.status]).toEqual([200, 200]);
    expect(second.body).toEqual(first.body);
    await redeem({ requestKey, rewardKey: 'percent-50' }).expect(409);
    await redeem({ rewardKey: 'unknown' }).expect(400);
    expect(await balance()).toBe(40);
    const [coupon, ...others] = await coupons();
    expect(others).toEqual([]);
    expect(coupon).toMatchObject({
      source: 'loyalty',
      fixed_amount_vnd: 50_000,
      discount_percent: 0,
      min_order_vnd: 500_000,
      max_discount_vnd: 50_000,
      usage_limit: 1,
    });
    expect(coupon?.code).toMatch(/^MU-[0-9A-F]{20}$/);
    const { start_date: start, expiration_date: end } = coupon as { start_date: Date; expiration_date: Date };
    expect(end.getTime() - start.getTime()).toBe(30 * DAY_MS);
    const { body } = await http().get(URL).set(member()).expect(200);
    expect(body).toMatchObject({
      balances: { available: 40, used: 60 },
      wallet: [{ rewardKey: 'fixed-60', coupon: { code: coupon?.code, usedAt: null } }],
    });
  });

  it('gives the free shipping an admin offers for points, and no other', async () => {
    const url = `${ADMIN_URL}/free-shipping`;
    for (const actor of [staff, member()]) {
      await http().get(url).set(actor).expect(403);
      await http().put(url).set(actor).send({ rewards: [] }).expect(403);
    }
    const offered = [
      { maxShippingVnd: 30_000, points: 35, minOrderVnd: 500_000, isActive: true },
      { maxShippingVnd: 50_000, points: 60, minOrderVnd: 2_000_000, isActive: true },
    ];
    expect((await http().get(url).set(admin).expect(200)).body).toEqual(offered);

    await adjust().expect(200);
    await redeem({ rewardKey: 'freeship-30000' }).expect(200);
    expect(await balance()).toBe(65);
    expect(await coupons()).toMatchObject([
      { benefit_type: 'freeship', max_shipping_vnd: 30_000, min_order_vnd: 500_000, max_discount_vnd: null },
    ]);

    const changed = [
      { ...offered[1], points: 50, isActive: false },
      { maxShippingVnd: 20_000, points: 20, minOrderVnd: 0, isActive: true },
    ];
    await http()
      .put(url)
      .set(admin)
      .send({ rewards: [changed[0], changed[0]] })
      .expect(400);
    expect((await http().put(url).set(admin).send({ rewards: changed }).expect(200)).body).toEqual(
      changed.toReversed(),
    );
    const { rewards } = (await http().get(URL).set(member()).expect(200)).body as { rewards: { key: string }[] };
    expect(rewards.filter(({ key }) => key.startsWith('freeship'))).toMatchObject([
      { key: 'freeship-20000', kind: 'freeship', points: 20, amount: 20_000, minOrderVnd: 0 },
    ]);
    for (const rewardKey of ['freeship-30000', 'freeship-50000'])
      expect((await redeem({ rewardKey }).expect(400)).body).toMatchObject({ reason: 'REWARD_UNKNOWN' });
    expect(await balance()).toBe(65);
  });

  it('never spends the same points twice', async () => {
    await adjust();
    const results = await Promise.all([redeem(), redeem(), redeem({ rewardKey: 'percent-50' })]);
    expect(results.map(({ status }) => status).sort()).toEqual([200, 409, 409]);
    expect(await coupons()).toHaveLength(1);
    expect(await balance()).toBeGreaterThanOrEqual(40);
  });

  it('gives the last gift to one member and takes it from stock', async () => {
    const { productId, rewardKey } = await addGift();
    const other = userId;
    await adjust();
    await addUser(++userId);
    await adjust();
    const results = await Promise.all(
      [other, userId].map((id) =>
        http()
          .post(`${URL}/redeem`)
          .set(member(id))
          .send({ rewardKey, requestKey: `last-gift-${id}` }),
      ),
    );
    expect(results.map(({ status }) => status).sort()).toEqual([200, 409]);
    expect(await productOf(productId)).toEqual({ stock: 0, sold: 0 });
    expect(
      await select('SELECT id FROM loyalty.loyalty_redemption WHERE gift_product_id = :productId', { productId }),
    ).toHaveLength(1);
    const movements = await select(
      `SELECT quantity_change FROM inventory.stock_movement WHERE product_id = :productId AND cause = 'loyalty_redemption'`,
      { productId },
    );
    expect(movements).toEqual([{ quantity_change: -1 }]);
  });

  it('offers only products the shop itself sells', async () => {
    const productId = await addProduct(sequelize, { is_archived: true });
    const gift = { productId, pointsCost: 40, titleEn: 'Gift', titleVi: 'Quà' };
    await http().post(`${ADMIN_URL}/gifts`).set(admin).send(gift).expect(404);
  });

  it('sends a gift to the address of its member, and counts it as sold once', async () => {
    const { productId, rewardKey } = await addGift();
    await adjust();
    const { body } = await redeem({ rewardKey }).expect(200);
    const { id } = body as { id: number };
    const fulfill = (fulfillmentReference: string) =>
      http().post(`${ADMIN_URL}/gifts/${id}/fulfill`).set(admin).send({ fulfillmentReference, handoverVerified: true });
    await fulfill('GHN-1').expect(409);
    const path = `${URL}/gifts/${id}/delivery`;
    for (const actor of [member(ADMIN_ID), admin]) await http().post(path).set(actor).send(delivery).expect(404);
    await http().post(path).set(member()).send({}).expect(400);
    const requested = await http().post(path).set(member()).send(delivery).expect(200);
    expect(requested.body).toMatchObject({ status: 'requested', shipping: { city: 'Huế', ward: null } });
    const queue = await http().get(ADMIN_URL).set(admin).expect(200);
    expect(queue.body).toMatchObject({ customers: { [userId]: { email: `${userId}@test.example` } } });
    expect((queue.body as { gifts: { id: number }[] }).gifts.map((gift) => gift.id)).toContain(id);
    await Promise.all([fulfill('GHN-1').expect(200), fulfill('GHN-1').expect(200)]);
    await fulfill('GHN-2').expect(409);
    await http().post(path).set(member()).send(delivery).expect(409);
    expect(await productOf(productId)).toEqual({ stock: 0, sold: 1 });
  });

  it('rewards old purchases only when an admin asks, once', async () => {
    const orderId = await insertRow(sequelize, 'orders."order"', {
      user_id: userId,
      status: 'DELIVERED',
      payment_status: 'PAID',
      subtotal_vnd: 1_000_000,
      discount_vnd: 100_000,
      total_vnd: 900_000,
      recipient_name: '-',
      phone: '-',
      address: '-',
      city: '-',
      delivered_at: new Date(Date.now() - 40 * DAY_MS),
      created_at: new Date(Date.now() - 41 * DAY_MS),
      updated_at: new Date(),
    });
    await app.get(LoyaltyFacade).creditMaturedOrders();
    expect(await balance()).toBe(0);
    const catchUp = () =>
      http().post(`${ADMIN_URL}/catch-up`).set(admin).send({ reason: 'Before the policy', confirm: true }).expect(200);
    await http().post(`${ADMIN_URL}/catch-up`).set(admin).send({ reason: 'Before the policy' }).expect(400);
    expect((await catchUp()).body).toEqual({ orders: 1, points: 22 });
    expect((await catchUp()).body).toEqual({ orders: 0, points: 0 });
    expect(
      await select(
        'SELECT source_reference, actor_user_id, details FROM loyalty.loyalty_ledger WHERE user_id = :userId',
      ),
    ).toMatchObject([
      { source_reference: `order:${orderId}`, actor_user_id: ADMIN_ID, details: { catchUp: 'Before the policy' } },
    ]);
  });
});

it('finds nobody for a search of separators', async () => {
  await sequelize.query(`UPDATE identity."user" SET phone = '0901234567' WHERE id = :userId`, {
    replacements: { userId },
  });
  const search = async (q: string) =>
    (await http().get('/api/v1/admin/users').query({ q }).set(admin).expect(200)).body as { total: number };
  expect((await search('- - -')).total).toBe(0);
  expect((await search('090 123-4567')).total).toBe(1);
});
