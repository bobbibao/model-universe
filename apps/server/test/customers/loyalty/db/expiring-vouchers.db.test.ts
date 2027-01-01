import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import { LoyaltyFacade } from '#modules/customers/loyalty/index.js';
import { insertRow } from '#test/support/insert-row.js';
import { startApi } from '#test/support/test-apps.js';

let app: Awaited<ReturnType<typeof startApi>>;
let sequelize: Sequelize;
beforeAll(async () => {
  app = await startApi();
  sequelize = app.get(Sequelize);
  await sequelize.query(
    `INSERT INTO identity."user" (id, email, password_hash, first_name, last_name, created_at, updated_at)
     VALUES (1, 'khach@test.example', '-', 'Lan', 'Trần', now(), now())`,
  );
});
afterAll(() => app.close());
beforeEach(() => sequelize.query('TRUNCATE loyalty.coupon CASCADE; TRUNCATE outbox.messages'));

const inHours = (hours: number) => new Date(Date.now() + hours * 3_600_000);
const addVoucher = (code: string, hours: number, columns: Readonly<Record<string, unknown>> = {}) =>
  insertRow(sequelize, 'loyalty.coupon', {
    code,
    title: code,
    source: 'test',
    owner_user_id: 1,
    start_date: inHours(-100),
    expiration_date: inHours(hours),
    discount_percent: 0,
    fixed_amount_vnd: 50_000,
    created_at: new Date(),
    updated_at: new Date(),
    ...columns,
  });
const announce = () => app.get(LoyaltyFacade).announceExpiringVouchers();
const announced = async () =>
  (
    await sequelize.query<{ code: string; hours: number }>(
      `SELECT payload->>'code' AS code, (payload->>'hours')::int AS hours FROM outbox.messages
        WHERE topic = 'loyalty.VoucherExpiring.v1' ORDER BY code, hours DESC`,
      { type: QueryTypes.SELECT },
    )
  ).map(({ code, hours }) => `${code} ${hours}`);

it('tells of a voucher once 72 hours and once 24 hours before it ends, however often it looks', async () => {
  const id = await addVoucher('A', 71);
  await addVoucher('B', 73);
  await Promise.all([announce(), announce()]);
  await announce();
  expect(await announced()).toEqual(['A 72']);
  await sequelize.query(`UPDATE loyalty.coupon SET expiration_date = now() + interval '23 hours' WHERE id = ${id}`);
  await announce();
  await announce();
  expect(await announced()).toEqual(['A 72', 'A 24']);
});

it('tells only the nearer limit of a voucher that already ends within a day', async () => {
  await addVoucher('A', 20);
  await announce();
  await announce();
  expect(await announced()).toEqual(['A 24']);
});

it('says nothing about a voucher nobody owns, or that is used, held, stopped or over', async () => {
  await addVoucher('PUBLIC', 20, { owner_user_id: null });
  await addVoucher('USED', 20, { used_at: new Date() });
  await addVoucher('SPENT', 20, { usage_limit: 1, usage_count: 1 });
  await addVoucher('STOPPED', 20, { is_active: false });
  await addVoucher('OVER', -1);
  await addVoucher('HELD', 20, { reserved_hold_id: 5 });
  await announce();
  expect(await announced()).toEqual([]);
});
