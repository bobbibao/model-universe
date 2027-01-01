import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import request from 'supertest';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { businessDay } from '#common/domain/business-day.js';
import type { IWheelStatistics } from '#modules/customers/loyalty/application/points/queries/get-wheel-statistics/get-wheel-statistics.query.js';
import type { IWheelPrize } from '#modules/customers/loyalty/domain/points/wheel.policy.js';
import { signedInAs } from '#test/support/fake-actor.resolver.js';
import { insertRow } from '#test/support/insert-row.js';
import { startApi } from '#test/support/test-apps.js';

const URL = '/api/v1/admin/wheel';
const ADMIN = signedInAs({ userId: 1, role: 'ADMIN' });
const TERMS = {
  label: 'Quà Tết',
  weight: 50,
  prize: { kind: 'voucher', percent: 10, maxDiscountVnd: 80_000, minOrderVnd: 400_000 },
  validDays: 3,
  isActive: true,
} as const;

let app: Awaited<ReturnType<typeof startApi>>;
let sequelize: Sequelize;
beforeAll(async () => {
  app = await startApi();
  sequelize = app.get(Sequelize);
  for (const id of [1, 101, 102, 103])
    await sequelize.query(
      `INSERT INTO identity."user" (id, email, password_hash, first_name, last_name, created_at, updated_at)
       VALUES (:id, :id || '@test.example', '-', 'Test', 'User', now(), now())`,
      { replacements: { id } },
    );
  await insertRow(sequelize, 'policies.commerce_policy', {
    ...{ name: 'loyalty', version: 1, settings: '{}', reason: '-', approved_by_user_id: 1, created_at: new Date() },
  });
});
afterAll(() => app.close());

const http = () => request(app.getHttpServer());
const prizes = async () => (await http().get(`${URL}/prizes`).set(ADMIN).expect(200)).body as IWheelPrize[];
const statistics = async (query = {}) =>
  (await http().get(`${URL}/statistics`).query(query).set(ADMIN).expect(200)).body as IWheelStatistics;
const onTheWheel = async () => {
  const { body } = await http().get('/api/v1/promotions/hub').expect(200);
  return (body as { wheelPrizes: { id: number; label: string }[] }).wheelPrizes;
};
const spin = (userId: number) =>
  http()
    .post('/api/v1/promotions/wheel')
    .set(signedInAs({ userId, role: 'USER' }));
const put = ({ id, ...terms }: IWheelPrize) => http().put(`${URL}/prizes/${id}`).set(ADMIN).send(terms);

it('is for an admin only', async () => {
  for (const role of ['STAFF', 'USER'] as const) {
    const actor = signedInAs({ userId: 101, role });
    for (const path of ['prizes', 'statistics']) await http().get(`${URL}/${path}`).set(actor).expect(403);
    await http().post(`${URL}/prizes`).set(actor).send(TERMS).expect(403);
    await http().put(`${URL}/prizes/1`).set(actor).send(TERMS).expect(403);
    await http().delete(`${URL}/prizes/1`).set(actor).expect(403);
  }
});

it('starts with the seven prizes of today', async () => {
  const first = await prizes();
  expect(first.map(({ label, weight }) => [label, weight])).toEqual([
    ['+2 điểm', 300],
    ['+5 điểm', 150],
    ['+20 điểm', 40],
    ['Freeship 30K', 160],
    ['Giảm 3%', 110],
    ['Giảm 5%', 40],
    ['Chúc may mắn', 200],
  ]);
  expect(await onTheWheel()).toEqual(first.map(({ id, label }) => ({ id, label })));
});

it('gives only what the admin left on the wheel, and says what came of it', async () => {
  const added = (await http().post(`${URL}/prizes`).set(ADMIN).send(TERMS).expect(201)).body as IWheelPrize;
  expect(added).toEqual({ ...TERMS, id: added.id });
  const [removed, ...others] = (await prizes()).filter(({ id }) => id !== added.id);
  await http().delete(`${URL}/prizes/${removed!.id}`).set(ADMIN).expect(204);
  await http().delete(`${URL}/prizes/${removed!.id}`).set(ADMIN).expect(404);
  await put(removed!).expect(404);
  for (const prize of others) await put({ ...prize, isActive: false }).expect(200);
  expect(await onTheWheel()).toEqual([{ id: added.id, label: TERMS.label }]);

  for (const userId of [101, 102]) {
    await insertRow(sequelize, 'loyalty.loyalty_ledger', {
      user_id: userId,
      actor_user_id: userId,
      source_reference: `seed:${userId}`,
      kind: 'adjust',
      balance_delta: 10,
      lifetime_delta: 0,
      used_delta: 0,
      policy_version: 1,
      reason: '-',
      details: '{}',
      created_at: new Date(),
    });
  }
  const won = await spin(101).expect(200);
  const { couponCode } = won.body as { couponCode: string };
  expect(won.body).toEqual({ prizeId: added.id, label: TERMS.label, prize: TERMS.prize, couponCode });
  const [coupon] = await sequelize.query<{ days: number; percent: number }>(
    `SELECT extract(day FROM expiration_date - start_date)::int AS days, discount_percent AS percent
       FROM loyalty.coupon WHERE code = :couponCode`,
    { replacements: { couponCode }, type: QueryTypes.SELECT },
  );
  expect(coupon).toEqual({ days: 3, percent: 10 });

  const renamed = { ...added, label: '+7 điểm', prize: { kind: 'points', points: 7 } } as const;
  await put(renamed).expect(200);
  await spin(102).expect(200);

  await http().delete(`${URL}/prizes/${added.id}`).set(ADMIN).expect(204);
  expect(await onTheWheel()).toEqual([]);
  expect((await spin(103).expect(409)).body).toMatchObject({ reason: 'WHEEL_CLOSED' });

  const none = { points: 0, vouchers: 0, usedVouchers: 0, discountVnd: 0, revenueVnd: 0 };
  const today = businessDay(new Date());
  const orderWith = (status: string) =>
    insertRow(sequelize, 'orders."order"', {
      ...{ user_id: 101, status, subtotal_vnd: 500_000, discount_vnd: 50_000, total_vnd: 450_000 },
      ...{ coupon_code: couponCode, benefit_snapshot: JSON.stringify({ voucher: { discountVnd: 50_000 } }) },
      ...{
        recipient_name: '-',
        phone: '0900000000',
        address: '-',
        city: '-',
        created_at: new Date(),
        updated_at: new Date(),
      },
    });
  await orderWith('CANCELLED');
  expect(await statistics({ from: today, to: today })).toEqual({
    from: today,
    to: today,
    players: 2,
    prizes: [
      { ...none, label: '+7 điểm', kind: 'points', wins: 1, points: 7 },
      { ...none, label: TERMS.label, kind: 'voucher', wins: 1, vouchers: 1 },
    ],
    days: [{ day: today, spins: 2 }],
  });
  await orderWith('PROCESSING');
  expect((await statistics()).prizes[1]).toMatchObject({ usedVouchers: 1, discountVnd: 50_000, revenueVnd: 450_000 });

  const before = await statistics({ from: '2026-01-01', to: '2026-01-03' });
  expect(before).toMatchObject({ players: 0, prizes: [] });
  expect(before.days.map(({ day }) => day)).toEqual(['2026-01-01', '2026-01-02', '2026-01-03']);

  const audited = await sequelize.query<{ action: string }>(
    `SELECT DISTINCT action FROM audit.audit_event WHERE entity_type = 'wheel_prize' ORDER BY action`,
    { type: QueryTypes.SELECT },
  );
  expect(audited.map(({ action }) => action)).toEqual([
    'loyalty.addWheelPrize',
    'loyalty.changeWheelPrize',
    'loyalty.removeWheelPrize',
  ]);
});
