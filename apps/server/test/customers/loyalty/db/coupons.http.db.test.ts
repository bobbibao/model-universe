import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { LoyaltyFacade } from '#modules/customers/loyalty/index.js';
import { signedInAs } from '#test/support/fake-actor.resolver.js';
import { insertRow } from '#test/support/insert-row.js';
import { startApi } from '#test/support/test-apps.js';

const URL = '/api/v1/admin/coupons';
const DAY_MS = 86_400_000;
const fromNow = (days: number) => new Date(Date.now() + days * DAY_MS).toISOString();

let app: Awaited<ReturnType<typeof startApi>>;
let sequelize: Sequelize;
let code: string;
let count = 0;
beforeAll(async () => {
  app = await startApi();
  sequelize = app.get(Sequelize);
  await sequelize.query(
    `INSERT INTO identity."user" (id, email, password_hash, first_name, last_name, created_at, updated_at)
     SELECT id, id || '@test.example', '-', 'Test', 'User', now(), now() FROM generate_series(1, 3) id`,
  );
});
afterAll(() => app.close());
beforeEach(() => {
  code = `TEST-${++count}`;
});

const http = () => request(app.getHttpServer());
const admin = signedInAs({ userId: 1, role: 'ADMIN' });
const terms = (changes: object = {}) => ({
  code,
  title: 'Mã kiểm thử',
  discountPercent: 5,
  startsAt: fromNow(-1),
  expiresAt: fromNow(1),
  ...changes,
});
const add = async (changes?: object): Promise<{ id: number }> =>
  (await http().post(URL).set(admin).send(terms(changes)).expect(201)).body as { id: number };
const change = (id: number, changes?: object) => http().put(`${URL}/${id}`).set(admin).send(terms(changes));
const remove = (id: number) => http().delete(`${URL}/${id}`).set(admin);
const search = async (query: object) =>
  (await http().get(URL).query(query).set(admin).expect(200)).body as { items: { code: string }[]; total: number };
const setColumns = (id: number, columns: string) =>
  sequelize.query(`UPDATE loyalty.coupon SET ${columns} WHERE id = :id`, { replacements: { id } });
const auditOf = (id: number) =>
  sequelize.query(
    `SELECT action, actor_user_id FROM audit.audit_event WHERE entity_type = 'coupon' AND entity_id = :id ORDER BY id`,
    { replacements: { id: String(id) }, type: QueryTypes.SELECT },
  );
const addOwned = (columns: object) =>
  insertRow(sequelize, 'loyalty.coupon', {
    code,
    title: '-',
    discount_percent: 5,
    start_date: fromNow(-1),
    expiration_date: fromNow(1),
    owner_user_id: 2,
    created_at: new Date(),
    updated_at: new Date(),
    ...columns,
  });

it('is for admins only', async () => {
  const calls = [
    () => http().get(URL),
    () => http().post(URL).send(terms()),
    () => http().put(`${URL}/1`).send(terms()),
    () => http().delete(`${URL}/1`),
  ];
  for (const call of calls) {
    await call().expect(401);
    for (const role of ['USER', 'STAFF'] as const)
      await call()
        .set(signedInAs({ userId: 2, role }))
        .expect(403);
  }
  await http().get('/api/v1/coupons/ANY/validate').query({ subtotalVnd: 1 }).expect(401);
});

describe('managing codes', () => {
  it('adds, changes and deletes a code and records who did it', async () => {
    const { id } = await add({ code: ` ${code.toLowerCase()} `, eligibleSkus: ['a', 'A'], usageLimit: 40 });
    const { body } = await change(id, { discountPercent: 4, isActive: false }).expect(200);
    expect(body).toMatchObject({ id, code, discountPercent: 4, isActive: false, eligibleSkus: null, usageLimit: null });
    await remove(id).expect(204);
    await remove(id).expect(404);
    await change(id).expect(404);
    expect(await auditOf(id)).toEqual(
      ['add', 'change', 'remove'].map((verb) => ({ action: `loyalty.${verb}Coupon`, actor_user_id: 1 })),
    );
  });

  it('gives a code to one coupon only, also when two are added at once', async () => {
    const answers = await Promise.all([1, 2].map(() => http().post(URL).set(admin).send(terms())));
    expect(answers.map(({ status }) => status).sort()).toEqual([201, 409]);
    const taken = code;
    code = `OTHER-${count}`;
    const { id } = await add();
    expect((await change(id, { code: taken }).expect(409)).body).toMatchObject({ reason: 'COUPON_CODE_TAKEN' });
  });

  it('refuses terms that make no sense', async () => {
    for (const changes of [{ code: 'A B' }, { discountPercent: 101 }, { startsAt: 'never' }, { title: ' ' }])
      await http().post(URL).set(admin).send(terms(changes)).expect(400);
    const { body } = await http()
      .post(URL)
      .set(admin)
      .send(terms({ discountPercent: 0 }))
      .expect(400);
    expect(body).toMatchObject({ reason: 'COUPON_TERMS_INVALID' });
  });

  it('keeps the use customers made of a code', async () => {
    const { id } = await add({ usageLimit: 5, budgetVnd: 100_000 });
    await setColumns(id, 'usage_count = 2, budget_used_vnd = 50000');
    await change(id, { usageLimit: 1 }).expect(400);
    await change(id, { budgetVnd: 49_999 }).expect(400);
    const { body } = await change(id, { usageLimit: 2, budgetVnd: 50_000 }).expect(200);
    expect(body).toMatchObject({ usageCount: 2, budgetUsedVnd: 50_000 });
    expect((await remove(id).expect(409)).body).toMatchObject({ reason: 'COUPON_IN_USE' });
  });

  it('never changes what a member holds, nor deletes the template it came from', async () => {
    const template = await add({ kind: 'member_template', discountPercent: 10 });
    for (const source of ['loyalty', 'member']) {
      code = `${source}-${count}`.toUpperCase();
      await addOwned({ source, template_id: template.id });
      const { items } = await search({ search: code });
      const { id } = items[0] as unknown as { id: number };
      for (const answer of [await change(id), await remove(id)])
        expect([answer.status, answer.body]).toMatchObject([409, { reason: 'COUPON_REWARD_IMMUTABLE' }]);
    }
    expect((await remove(template.id).expect(409)).body).toMatchObject({ reason: 'COUPON_IN_USE' });
  });

  it('finds codes by text and state', async () => {
    const mark = `FIND${count}`;
    for (const [name, changes] of [
      ['LIVE', {}],
      ['OFF', { isActive: false }],
      ['OLD', { startsAt: fromNow(-3), expiresAt: fromNow(-2) }],
      ['SOON', { startsAt: fromNow(1), expiresAt: fromNow(2) }],
    ] as const)
      await add({ code: `${mark}-${name}`, ...changes });
    const codes = async (query: object) =>
      (await search({ search: mark.toLowerCase(), sort: 'code', direction: 'asc', ...query })).items.map((item) =>
        item.code.replace(`${mark}-`, ''),
      );
    expect(await codes({})).toEqual(['LIVE', 'OFF', 'OLD', 'SOON']);
    expect(await codes({ status: 'active' })).toEqual(['LIVE']);
    expect(await codes({ status: 'inactive' })).toEqual(['OFF']);
    expect(await codes({ status: 'expired' })).toEqual(['OLD']);
    expect(await codes({ sort: 'expiresAt', perPage: 1 })).toEqual(['OLD']);
    expect(await search({ search: '%' })).toMatchObject({ items: [], total: 0 });
  });
});

describe('a typed code', () => {
  const validate = (subtotalVnd = 3_000_000, userId = 2) =>
    http()
      .get(`/api/v1/coupons/${code.toLowerCase()}/validate`)
      .query({ subtotalVnd })
      .set(signedInAs({ userId, role: 'USER' }));

  it('shows what it gives', async () => {
    await add({ maxDiscountVnd: 100_000 });
    expect((await validate().expect(200)).body).toMatchObject({ code, discountPercent: 5, maxDiscountVnd: 100_000 });
  });

  it('says why it cannot be used', async () => {
    expect((await validate().expect(404)).body).toMatchObject({ reason: 'COUPON_NOT_FOUND' });
    const { id } = await add({ minOrderVnd: 900_000 });
    expect((await validate(899_999).expect(400)).body).toMatchObject({ reason: 'MINIMUM_ORDER' });
    await change(id, { startsAt: fromNow(-3), expiresAt: fromNow(-2) }).expect(200);
    expect((await validate().expect(400)).body).toMatchObject({ reason: 'COUPON_EXPIRED' });
  });

  it('does not tell a stranger about the code of a member', async () => {
    await addOwned({ source: 'member' });
    await validate().expect(200);
    await validate(3_000_000, 3).expect(404);
  });
});

it('keeps the standing offers valid without undoing what an admin changed', async () => {
  const facade = app.get(LoyaltyFacade);
  await add({ code: 'FREESHIP50', benefitType: 'freeship', maxShippingVnd: 50_000, minOrderVnd: 2_000_000 });
  await Promise.all([facade.renewStandingOffers(), facade.renewStandingOffers()]);
  const offers = () =>
    sequelize.query<{ code: string; is_active: boolean; days: number; min_order_vnd: number }>(
      `SELECT code, is_active, round(extract(epoch FROM expiration_date - now()) / 86400)::int days, min_order_vnd
       FROM loyalty.coupon WHERE code IN ('FREESHIP10', 'FREESHIP50', 'MEMBER-MONTHLY') ORDER BY code`,
      { type: QueryTypes.SELECT },
    );
  // The code of before is stopped once, when the new one comes.
  expect((await offers()).map(({ code, is_active, days }) => [code, is_active, days])).toEqual([
    ['FREESHIP10', true, 365],
    ['FREESHIP50', false, expect.any(Number)],
    ['MEMBER-MONTHLY', true, 365],
  ]);
  const offered = await search({ benefitType: 'freeship', isForEverybody: 'true', status: 'active' });
  const codes = offered.items.map((row) => row.code);
  expect(codes).toContain('FREESHIP10');
  expect(codes).not.toContain('FREESHIP50');
  expect(codes).not.toContain('MEMBER-MONTHLY');
  expect(await facade.listFreeShipping()).toEqual([
    { code: 'FREESHIP10', minOrderVnd: 500_000, maxShippingVnd: 10_000 },
  ]);
  await sequelize.query(`UPDATE loyalty.coupon SET expiration_date = now() + interval '29 days', min_order_vnd = 7,
    is_active = true WHERE code LIKE 'FREESHIP%'`);
  await sequelize.query(
    `UPDATE loyalty.coupon SET expiration_date = now() + interval '31 days' WHERE code = 'MEMBER-MONTHLY'`,
  );
  await facade.renewStandingOffers();
  expect(await offers()).toEqual([
    { code: 'FREESHIP10', is_active: true, days: 365, min_order_vnd: 7 },
    { code: 'FREESHIP50', is_active: true, days: 29, min_order_vnd: 7 },
    { code: 'MEMBER-MONTHLY', is_active: true, days: 31, min_order_vnd: 0 },
  ]);
});
