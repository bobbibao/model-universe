import { Sequelize } from 'sequelize-typescript';
import request from 'supertest';
import { afterAll, beforeAll, expect, it } from 'vitest';
import type { IMyPromotionsView } from '#modules/customers/loyalty/application/coupons/queries/get-my-promotions/get-my-promotions.query.js';
import type { IPromotionsView } from '#modules/customers/loyalty/application/coupons/queries/get-promotions/get-promotions.query.js';
import { shopDate } from '#modules/customers/loyalty/domain/missions/daily-games.policy.js';
import { signedInAs } from '#test/support/fake-actor.resolver.js';
import { insertRow } from '#test/support/insert-row.js';
import { startApi } from '#test/support/test-apps.js';

const URL = '/api/v1/promotions';
const DAY_MS = 86_400_000;
const MEMBER = 101;
const OTHER = 102;
const inDays = (days: number) => new Date(Date.now() + days * DAY_MS);

let app: Awaited<ReturnType<typeof startApi>>;
let sequelize: Sequelize;
beforeAll(async () => {
  app = await startApi();
  sequelize = app.get(Sequelize);
  for (const id of [MEMBER, OTHER])
    await sequelize.query(
      `INSERT INTO identity."user" (id, email, password_hash, first_name, last_name, created_at, updated_at)
       VALUES (:id, :id || '@test.example', '-', 'Test', 'User', now(), now())`,
      { replacements: { id } },
    );
});
afterAll(() => app.close());

const page = async () => (await request(app.getHttpServer()).get(`${URL}/hub`).expect(200)).body as IPromotionsView;
const mine = async (userId = MEMBER) => {
  const actor = signedInAs({ userId, role: 'USER' });
  return (await request(app.getHttpServer()).get(`${URL}/mine`).set(actor).expect(200)).body as IMyPromotionsView;
};
const addCoupon = (code: string, columns: Readonly<Record<string, unknown>> = {}) =>
  insertRow(sequelize, 'loyalty.coupon', {
    code,
    title: code,
    discount_percent: 5,
    start_date: inDays(-1),
    expiration_date: inDays(5),
    is_public: true,
    created_at: new Date(),
    updated_at: new Date(),
    ...columns,
  });
const addEntry = (userId: number, columns: Readonly<Record<string, unknown>>) =>
  insertRow(sequelize, 'loyalty.loyalty_ledger', {
    user_id: userId,
    actor_user_id: userId,
    source_reference: `test:${userId}:${Math.random()}`,
    kind: 'adjust',
    balance_delta: 0,
    lifetime_delta: 0,
    used_delta: 0,
    policy_version: 1,
    reason: '-',
    details: '{}',
    created_at: new Date(),
    ...columns,
  });

it('needs a signed-in person only for the own part', async () => {
  await request(app.getHttpServer()).get(`${URL}/mine`).expect(401);
  expect(await page()).toMatchObject({ loyaltyOpen: false, standing: [], drops: [], events: [] });
});

it('shows the public codes and hides the code of a voucher to save', async () => {
  const drop = { requires_claim: true, claim_limit: 10, claimed_count: 4 };
  await addCoupon('BIG', { min_order_vnd: 900_000 });
  await addCoupon('SMALL', { min_order_vnd: 100_000 });
  await addCoupon('SHIP', { benefit_type: 'freeship', discount_percent: 0, max_shipping_vnd: 30_000 });
  await addCoupon('USED-UP', { usage_limit: 1, usage_count: 1 });
  await addCoupon('HIDDEN', { is_public: false });
  await addCoupon('OFF', { is_active: false });
  await addCoupon('PERSONAL', { owner_user_id: OTHER });
  await addCoupon('LATER', { start_date: inDays(0.5) });
  const open = await addCoupon('DROP-OPEN', drop);
  await addCoupon('DROP-SOON', { ...drop, claim_limit: null, start_date: inDays(0.5) });
  await addCoupon('DROP-FAR', { ...drop, start_date: inDays(1.5) });
  await addCoupon('DROP-OVER', { ...drop, expiration_date: inDays(-0.1) });

  const shown = await page();
  expect(shown.standing.map(({ code }) => code)).toEqual(['SHIP', 'SMALL', 'BIG']);
  expect(shown.drops.map(({ title, code, remaining }) => [title, code, remaining])).toEqual([
    ['DROP-OPEN', null, 6],
    ['DROP-SOON', null, null],
  ]);

  await insertRow(sequelize, 'loyalty.voucher_claim', { user_id: MEMBER, coupon_id: open, created_at: new Date() });
  expect((await mine()).saved).toEqual([{ couponId: open, code: 'DROP-OPEN' }]);
  expect((await mine(OTHER)).saved).toEqual([]);
});

it('shows a member the own points, streak, spin and missions', async () => {
  const today = shopDate(new Date());
  await addEntry(MEMBER, { balance_delta: 200, lifetime_delta: 200 });
  await addEntry(MEMBER, {
    kind: 'checkin',
    details: JSON.stringify({ date: shopDate(inDays(-1)), day: 3 }),
  });
  await addEntry(MEMBER, { kind: 'wheel', source_reference: `wheel:${MEMBER}:${today}:1` });
  await addEntry(MEMBER, { kind: 'mission', source_reference: `mission:share:${MEMBER}` });

  const before = await mine();
  expect(before).toMatchObject({
    member: { available: 200, lifetime: 200, tier: { name: 'BRONZE' }, rank: { code: 'MU-RANK01' } },
    checkIn: { doneToday: false, streak: 3, nextReward: { day: 4 } },
    spunToday: true,
  });
  expect(before.missions.filter(({ claimed }) => claimed).map(({ key }) => key)).toEqual(['share']);

  await addEntry(MEMBER, { kind: 'checkin', details: JSON.stringify({ date: today, day: 4 }) });
  expect((await mine()).checkIn).toMatchObject({ doneToday: true, streak: 4, nextReward: { day: 5 } });
  expect(await mine(OTHER)).toMatchObject({
    member: { available: 0, tier: { name: 'MEMBER' }, rank: null, pending: { orders: 0, points: 0 } },
    checkIn: { doneToday: false, streak: 0, nextReward: { day: 1 } },
    spunToday: false,
  });
});
