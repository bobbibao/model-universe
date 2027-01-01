import { randomUUID } from 'node:crypto';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import { accountReferredEvent } from '#events/identity.events.js';
import type { IMyPromotionsView } from '#modules/customers/loyalty/application/coupons/queries/get-my-promotions/get-my-promotions.query.js';
import { RedeemReferralOnAccountReferredHandler } from '#modules/customers/loyalty/application/points/commands/redeem-referral/redeem-referral-on-account-referred.handler.js';
import { signedInAs } from '#test/support/fake-actor.resolver.js';
import { startApi } from '#test/support/test-apps.js';

const URL = '/api/v1/promotions';
let app: Awaited<ReturnType<typeof startApi>>;
let sequelize: Sequelize;
let lastId = 500;
const addUser = async (age = '0 days', isActive = true) => {
  const id = ++lastId;
  await sequelize.query(
    `INSERT INTO identity."user" (id, email, password_hash, first_name, last_name, is_active, created_at, updated_at)
     VALUES (:id, :id || '@test.example', '-', 'Test', 'User', :isActive, now() - CAST(:age AS interval), now())`,
    { replacements: { id, age, isActive } },
  );
  return id;
};
const as = (userId: number) => signedInAs({ userId, role: 'USER' });
const mine = async (userId: number) =>
  ((await request(app.getHttpServer()).get(`${URL}/mine`).set(as(userId)).expect(200)).body as IMyPromotionsView)
    .referral;
const enter = (userId: number, code: string) =>
  request(app.getHttpServer()).post(`${URL}/referral`).set(as(userId)).send({ code });
const pointsOf = (userId: number) =>
  sequelize.query(
    'SELECT balance_delta, lifetime_delta, kind FROM loyalty.loyalty_ledger WHERE user_id = :userId ORDER BY id',
    { type: QueryTypes.SELECT, replacements: { userId } },
  );

beforeAll(async () => {
  app = await startApi();
  sequelize = app.get(Sequelize);
});
afterAll(() => app.close());

let referrer: number;
let code: string;
beforeEach(async () => {
  referrer = await addUser('90 days');
  ({ code } = await mine(referrer));
});

it('gives both their points once, more to the member who shared the code, and none for the tier', async () => {
  const friend = await addUser();
  expect(await mine(friend)).toMatchObject({ friends: 0, points: 0, canEnterCode: true });
  const answers = await Promise.all([enter(friend, code), enter(friend, ` ${code.toLowerCase()} `)]);
  expect(answers.map(({ status }) => status).sort()).toEqual([200, 409]);
  expect(answers.find(({ status }) => status === 200)?.body).toEqual({ points: 20 });
  expect((await enter(friend, code)).body).toMatchObject({ reason: 'REFERRAL_USED' });

  expect(await pointsOf(friend)).toEqual([{ balance_delta: 20, lifetime_delta: 0, kind: 'earn' }]);
  expect(await pointsOf(referrer)).toEqual([{ balance_delta: 50, lifetime_delta: 0, kind: 'earn' }]);
  expect(await mine(friend)).toMatchObject({ canEnterCode: false });
  expect(await mine(referrer)).toEqual({ code, friends: 1, points: 50, canEnterCode: false });
  const told = await sequelize.query(
    `SELECT payload->>'source' AS source FROM outbox.messages
      WHERE topic = 'loyalty.PointsEarned.v1' AND (payload->>'userId')::int IN (:friend, :referrer) ORDER BY seq`,
    { type: QueryTypes.SELECT, replacements: { friend, referrer } },
  );
  expect(told).toEqual([{ source: 'welcome' }, { source: 'referral' }]);
});

it('refuses a code that names nobody, a locked member, oneself, or an account that is not new', async () => {
  const friend = await addUser();
  const locked = await addUser('90 days', false);
  const old = await addUser('8 days');
  const reasonOf = async (userId: number, tried: string) =>
    ((await enter(userId, tried)).body as { reason: string }).reason;
  expect(await reasonOf(friend, 'AAAAAAA')).toBe('REFERRAL_UNKNOWN');
  expect(await reasonOf(await addUser(), (await mine(locked)).code)).toBe('REFERRAL_UNKNOWN');
  expect(await reasonOf(friend, (await mine(friend)).code)).toBe('REFERRAL_OWN');
  expect(await reasonOf(old, code)).toBe('REFERRAL_TOO_LATE');
  expect(await pointsOf(friend)).toEqual([]);
  await request(app.getHttpServer()).post(`${URL}/referral`).send({ code }).expect(401);
});

it('tells anybody whether a code exists, and nothing else', async () => {
  const check = async (tried: string) =>
    (await request(app.getHttpServer()).get(`${URL}/referral`).query({ code: tried }).expect(200)).body as unknown;
  expect([await check(code), await check('AAAAAAA')]).toEqual([{ isValid: true }, { isValid: false }]);
});

it('pays the member for ten friends in thirty days; the eleventh friend still gets the welcome', async () => {
  for (let count = 0; count < 11; count++) await enter(await addUser(), code).expect(200);
  expect(await pointsOf(lastId)).toHaveLength(1);
  expect(await mine(referrer)).toMatchObject({ friends: 10, points: 500 });
});

it('keeps the code of the sign-up form, also before its points came', async () => {
  const other = await addUser('80 days');
  const friend = await addUser();
  await sequelize.query('UPDATE identity."user" SET referral_code = :code WHERE id = :friend', {
    replacements: { code, friend },
  });
  expect(await mine(friend)).toMatchObject({ canEnterCode: false });
  expect((await enter(friend, (await mine(other)).code)).body).toMatchObject({ reason: 'REFERRAL_USED' });
  expect(await pointsOf(other)).toEqual([]);
  await enter(friend, code).expect(200);
  expect(await pointsOf(referrer)).toHaveLength(1);
});

it('counts the code of the sign-up form once, and a wrong one does not come back forever', async () => {
  const friend = await addUser();
  const handler = app.get(RedeemReferralOnAccountReferredHandler);
  const deliver = (typed: string, occurredAt = new Date()) =>
    handler.handle({
      ...accountReferredEvent.of({ userId: friend, code: typed }),
      id: randomUUID(),
      occurredAt,
    });
  await deliver('AAAAAAA');
  expect(await pointsOf(friend)).toEqual([]);
  // The worker was away for longer than a code can be entered.
  await sequelize.query(`UPDATE identity."user" SET created_at = now() - interval '9 days' WHERE id = :friend`, {
    replacements: { friend },
  });
  const signedUpAt = new Date(Date.now() - 9 * 86_400_000);
  await Promise.all([deliver(code, signedUpAt), deliver(code, signedUpAt)]);
  expect(await pointsOf(friend)).toHaveLength(1);
  expect(await pointsOf(referrer)).toHaveLength(1);
});
