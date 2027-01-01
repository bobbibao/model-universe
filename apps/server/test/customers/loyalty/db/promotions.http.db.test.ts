import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { shopDate } from '#modules/customers/loyalty/domain/points/daily-games.policy.js';
import { addProduct } from '#test/fakes/product-rows.js';
import { signedInAs } from '#test/support/fake-actor.resolver.js';
import { insertRow } from '#test/support/insert-row.js';
import { startApi } from '#test/support/test-apps.js';

const URL = '/api/v1/promotions';
const DAY_MS = 86_400_000;
const PERKS = ['checkin', 'wheel', 'missions/review', 'vouchers/1/claim'];

let app: Awaited<ReturnType<typeof startApi>>;
let sequelize: Sequelize;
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
});
afterAll(() => app.close());
beforeEach(() => addUser(++userId));

const member = (id = userId) => signedInAs({ userId: id, role: 'USER' });
const take = (perk: string, actor = member()) => request(app.getHttpServer()).post(`${URL}/${perk}`).set(actor);
const select = <T extends object>(sql: string) =>
  sequelize.query<T>(sql, { replacements: { userId }, type: QueryTypes.SELECT });
const ledger = () =>
  select<{ kind: string; balance_delta: number; lifetime_delta: number }>(
    'SELECT kind, balance_delta, lifetime_delta FROM loyalty.loyalty_ledger WHERE user_id = :userId ORDER BY id',
  );
const addEntry = (columns: Readonly<Record<string, unknown>>) =>
  insertRow(sequelize, 'loyalty.loyalty_ledger', {
    user_id: userId,
    actor_user_id: userId,
    source_reference: `test:${userId}:${Math.random()}`,
    kind: 'adjust',
    balance_delta: 5,
    lifetime_delta: 0,
    used_delta: 0,
    policy_version: 1,
    reason: '-',
    details: '{}',
    created_at: new Date(),
    ...columns,
  });
const addDrop = (columns: Readonly<Record<string, unknown>> = {}) =>
  insertRow(sequelize, 'loyalty.coupon', {
    code: `DROP-${Math.random()}`,
    title: '-',
    discount_percent: 5,
    start_date: new Date(Date.now() - DAY_MS),
    expiration_date: new Date(Date.now() + DAY_MS),
    requires_claim: true,
    created_at: new Date(),
    updated_at: new Date(),
    ...columns,
  });

it('needs a signed-in customer', async () => {
  const http = request(app.getHttpServer());
  await http.get(`${URL}/rewards/recent`).expect(401);
  for (const perk of PERKS) {
    await http.post(`${URL}/${perk}`).expect(401);
    for (const role of ['ADMIN', 'STAFF'] as const) await take(perk, signedInAs({ userId: 1, role })).expect(403);
  }
});

it('gives nothing before the owner approved the loyalty policy', async () => {
  await sequelize.query(`UPDATE identity."user" SET phone = '0901234567', address = 'Huế' WHERE id = :userId`, {
    replacements: { userId },
  });
  for (const perk of ['checkin', 'wheel', 'missions/complete_profile']) {
    const { status, body } = await take(perk);
    expect([status, body]).toMatchObject([409, { reason: 'POLICY_APPROVAL_REQUIRED' }]);
  }
  expect(await ledger()).toEqual([]);
});

describe('with an approved policy', () => {
  beforeAll(() =>
    insertRow(sequelize, 'policies.commerce_policy', {
      name: 'loyalty',
      version: 1,
      settings: '{}',
      reason: '-',
      approved_by_user_id: 1,
      created_at: new Date(),
    }),
  );

  it('checks in once a day, however often it is asked', async () => {
    const results = await Promise.all([take('checkin'), take('checkin')]);
    expect(results.map(({ status }) => status).sort()).toEqual([200, 409]);
    expect((await take('checkin').expect(409)).body).toMatchObject({ reason: 'CHECKIN_DONE' });
    expect(await ledger()).toEqual([{ kind: 'checkin', balance_delta: 1, lifetime_delta: 0 }]);
  });

  it('gives free shipping that only this member can use on the seventh day', async () => {
    const date = shopDate(new Date(Date.now() - DAY_MS));
    await addEntry({ kind: 'checkin', details: JSON.stringify({ date, day: 6 }) });
    const { body } = await take('checkin').expect(200);
    expect(body).toMatchObject({ day: 7, streak: 7, points: 5 });
    expect(await select('SELECT * FROM loyalty.coupon WHERE owner_user_id = :userId')).toMatchObject([
      {
        code: (body as { couponCode: string }).couponCode,
        source: 'loyalty',
        benefit_type: 'freeship',
        usage_limit: 1,
        profit_guard: true,
      },
    ]);
  });

  it('leaves the spin unused when the member has fewer than ten available points', async () => {
    await addEntry({ balance_delta: 9, lifetime_delta: 120 });
    expect((await take('wheel').expect(409)).body).toMatchObject({ reason: 'NOT_ENOUGH_POINTS' });
    expect(await ledger()).toEqual([{ kind: 'adjust', balance_delta: 9, lifetime_delta: 120 }]);
    await addEntry({ balance_delta: 1 });
    await take('wheel').expect(200);
    expect(
      await select('SELECT sum(used_delta)::int AS spent FROM loyalty.loyalty_ledger WHERE user_id = :userId'),
    ).toEqual([{ spent: 10 }]);
  });

  it('spins once a day, and a voucher that was won exists', async () => {
    let wonCoupons = 0;
    for (let member = 0; member < 25; member++) {
      await addEntry({ balance_delta: 20 });
      const results = await Promise.all([take('wheel'), take('wheel')]);
      expect(results.map(({ status }) => status).sort()).toEqual([200, 409]);
      const won = results.find(({ status }) => status === 200)?.body as {
        prize: { kind: string; points?: number };
        couponCode: string | null;
      };
      expect(await ledger()).toEqual([
        { kind: 'adjust', balance_delta: 20, lifetime_delta: 0 },
        { kind: 'redeem', balance_delta: -10, lifetime_delta: 0 },
        { kind: 'wheel', balance_delta: won.prize.points ?? 0, lifetime_delta: 0 },
      ]);
      expect(results.find(({ status }) => status === 409)?.body).toMatchObject({ reason: 'WHEEL_DONE' });
      const coupons = await select<{ code: string }>('SELECT code FROM loyalty.coupon WHERE owner_user_id = :userId');
      expect(coupons.map(({ code }) => code)).toEqual(won.couponCode ? [won.couponCode] : []);
      expect(won.couponCode !== null).toBe(['voucher', 'freeship'].includes(won.prize.kind));
      wonCoupons += coupons.length;
      await addUser(++userId);
    }
    expect(wonCoupons).toBeLessThan(25);
  });

  it('gives the points of a mission once, and only when it is done', async () => {
    await take('missions/share').expect(404);
    for (const mission of ['complete_profile', 'first_order', 'review'])
      expect((await take(`missions/${mission}`).expect(409)).body).toMatchObject({ reason: 'MISSION_INCOMPLETE' });
    await sequelize.query(`UPDATE identity."user" SET phone = '0901234567', address = 'Huế' WHERE id = :userId`, {
      replacements: { userId },
    });
    await insertRow(sequelize, 'engagement.review', {
      product_id: await addProduct(sequelize),
      user_id: userId,
      rating: 5,
      title: '-',
      content: ` ${'a'.repeat(30)} `,
      created_at: new Date(),
      updated_at: new Date(),
    });
    for (const [mission, points] of [
      ['complete_profile', 20],
      ['review', 10],
    ] as const) {
      const results = await Promise.all([take(`missions/${mission}`), take(`missions/${mission}`)]);
      expect(results.map(({ status }) => status).sort()).toEqual([200, 409]);
      expect(results.find(({ status }) => status === 200)?.body).toEqual({ mission, points });
    }
    expect((await ledger()).reduce((sum, entry) => sum + entry.balance_delta, 0)).toBe(30);
  });

  it('shows the points that came while the member was away', async () => {
    const old = await addEntry({ created_at: new Date(Date.now() - 15 * DAY_MS) });
    const gained = await addEntry({ balance_delta: 7 });
    const lost = await addEntry({ balance_delta: -2 });
    await take('checkin').expect(200);
    const { body } = await request(app.getHttpServer()).get(`${URL}/rewards/recent`).set(member()).expect(200);
    expect(body).toMatchObject({ balance: 11, rewards: [{ id: gained, points: 7, kind: 'adjust' }] });
    const { latestId, rewards } = body as { latestId: number; rewards: unknown[] };
    expect(latestId).toBeGreaterThan(lost);
    expect(lost).toBeGreaterThan(old);
    expect(rewards).toHaveLength(1);
  });
});

describe('a voucher to save', () => {
  it('goes to as many members as it is for, once each', async () => {
    const couponId = await addDrop({ claim_limit: 1 });
    const first = userId;
    await addUser(++userId);
    const results = await Promise.all([
      take(`vouchers/${couponId}/claim`, member(first)),
      take(`vouchers/${couponId}/claim`),
    ]);
    expect(results.map(({ status }) => status).sort()).toEqual([200, 409]);
    expect(await select('SELECT claimed_count FROM loyalty.coupon ORDER BY id DESC LIMIT 1')).toEqual([
      { claimed_count: 1 },
    ]);
    const open = await addDrop();
    await take(`vouchers/${open}/claim`).expect(200);
    expect((await take(`vouchers/${open}/claim`).expect(409)).body).toMatchObject({ reason: 'DROP_CLAIMED' });
  });

  it.each([
    ['does not need saving', { requires_claim: false }, 404, 'NOT_FOUND'],
    ['is off', { is_active: false }, 404, 'NOT_FOUND'],
    ['belongs to somebody', { owner_user_id: 1 }, 404, 'NOT_FOUND'],
    ['is of a promotion that no longer runs', { code: 'D261224-12' }, 404, 'NOT_FOUND'],
    ['opens later', { start_date: new Date(Date.now() + 1000 * 60) }, 409, 'DROP_NOT_OPEN'],
    ['has expired', { expiration_date: new Date(Date.now() - 1000) }, 409, 'DROP_EXPIRED'],
    ['is for a higher tier', { min_tier: 'GOLD' }, 409, 'VOUCHER_TIER'],
  ])('is refused when it %s', async (_name, columns, status, reason) => {
    const response = await take(`vouchers/${await addDrop(columns)}/claim`);
    expect(response.status).toBe(status);
    if (status === 409) expect(response.body).toMatchObject({ reason });
    expect(await select('SELECT id FROM loyalty.voucher_claim WHERE user_id = :userId')).toEqual([]);
  });
});
