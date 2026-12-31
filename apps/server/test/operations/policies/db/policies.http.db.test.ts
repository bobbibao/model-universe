import { DEFAULT_VOUCHER_POLICY } from '@mu/domain';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import request from 'supertest';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { PoliciesFacade } from '#modules/operations/policies/index.js';
import type { IActor } from '#platform/auth/actor.interface.js';
import { signedInAs } from '#test/support/fake-actor.resolver.js';
import { startApi } from '#test/support/test-apps.js';

const URL = '/api/v1/admin/policies';
const ADMIN: IActor = { userId: 1, role: 'ADMIN' };
const SETTINGS = { inboundCod: 'not_supported' };

let app: Awaited<ReturnType<typeof startApi>>;
let sequelize: Sequelize;
beforeAll(async () => {
  app = await startApi();
  sequelize = app.get(Sequelize);
  await sequelize.query(
    `INSERT INTO identity."user" (id, email, password_hash, first_name, last_name, created_at, updated_at)
     SELECT id, id || '@test.example', '-', 'Test', 'User', now(), now() FROM generate_series(1, 2) id`,
  );
});
afterAll(() => app.close());

const approve = (name: string, body: object = {}, actor = ADMIN) =>
  request(app.getHttpServer())
    .post(`${URL}/${name}/approval`)
    .set(signedInAs(actor))
    .send({ expectedVersion: 0, settings: SETTINGS, reason: 'Owner decision', isConfirmed: true, ...body });
const versions = (name: string) =>
  sequelize.query<{ version: number; approved_by_user_id: number }>(
    'SELECT version, approved_by_user_id FROM policies.commerce_policy WHERE name = :name ORDER BY version',
    { replacements: { name }, type: QueryTypes.SELECT },
  );

it('is only for admins', async () => {
  const http = request(app.getHttpServer());
  await http.get(URL).expect(401);
  await http.post(`${URL}/buyback/approval`).expect(401);
  for (const role of ['USER', 'STAFF'] as const) {
    await http
      .get(URL)
      .set(signedInAs({ userId: 2, role }))
      .expect(403);
    await approve('buyback', {}, { userId: 2, role }).expect(403);
  }
  expect(await versions('buyback')).toEqual([]);
});

it('approves the next version once, with its audit entry', async () => {
  const results = await Promise.all([approve('buyback'), approve('buyback'), approve('buyback')]);
  expect(results.map(({ status }) => status).sort()).toEqual([201, 409, 409]);
  expect((await approve('buyback').expect(409)).body).toMatchObject({ reason: 'POLICY_CHANGED' });
  await approve('buyback', { expectedVersion: 5 }).expect(409);
  const { body } = await approve('buyback', { expectedVersion: 1, settings: { ...SETTINGS, note: 2 } }).expect(201);
  expect(body).toMatchObject({ name: 'buyback', version: 2, approvedByUserId: 1, settings: { note: 2 } });
  expect(await versions('buyback')).toEqual([1, 2].map((version) => ({ version, approved_by_user_id: 1 })));
  const audit = await sequelize.query(
    `SELECT diff->>'version' AS version FROM audit.audit_event WHERE action = 'policies.approve' ORDER BY id`,
    { type: QueryTypes.SELECT },
  );
  expect(audit).toEqual([{ version: '1' }, { version: '2' }]);
});

it('refuses what is not confirmed, unknown or not a rule of the shop', async () => {
  await approve('buyback', { expectedVersion: 2, isConfirmed: false }).expect(400);
  await approve('buyback', { expectedVersion: 2, reason: '  ' }).expect(400);
  await approve('staff_access:1').expect(400);
  const { status, body } = await approve('buyback', { expectedVersion: 2, settings: { inboundCod: 'yes' } });
  expect([status, body]).toMatchObject([400, { reason: 'POLICY_SETTINGS_INVALID' }]);
  expect(await versions('buyback')).toHaveLength(2);
});

it('leaves the legal approval of pawns to admins with the compliance scope', async () => {
  const settings = {
    dailyRateBasisPoints: 0,
    cashFlowClock: 'elapsed_24h_periods',
    dayCount: 'completed_days',
    rounding: 'nearest',
    calculation: 'compound_0_3_v2',
    graceDays: 2,
    interestStopEvent: 'verified_repayment',
    legalMode: 'approved',
    legalReference: 'Contract 12/2026',
  };
  const refused = await approve('pawn', { settings }, { ...ADMIN, scopes: ['finance'] }).expect(403);
  expect(refused.body).toMatchObject({ reason: 'COMPLIANCE_SCOPE_REQUIRED' });
  await approve('pawn', { settings }, { ...ADMIN, scopes: ['compliance'] }).expect(201);
});

it('answers other modules and keeps the scopes of admins in the same history', async () => {
  const policies = app.get(PoliciesFacade);
  expect(await policies.findLatest('buyback')).toMatchObject({ version: 2, settings: { note: 2 } });
  expect(await policies.findLatest('voucher')).toBeNull();
  expect(await policies.firstApprovedAt('voucher')).toBeNull();
  expect(await policies.firstApprovedAt('buyback')).toBeInstanceOf(Date);

  const change = { userId: 2, scopes: ['finance'], previousScopes: [], assignedByUserId: 1, reason: '-' } as const;
  for (let time = 0; time < 2; time++)
    await app.get<IUnitOfWork>(UNIT_OF_WORK).run((transaction) => policies.recordScopes(change, transaction));
  const { body } = await request(app.getHttpServer()).get(`${URL}?perPage=2&page=2`).set(signedInAs(ADMIN)).expect(200);
  expect(body).toMatchObject({
    total: 5,
    items: [{ name: 'pawn' }, { name: 'staff_access:2', version: 2, settings: { scopes: ['finance'] } }],
  });
  const filtered = await request(app.getHttpServer()).get(`${URL}?name=buyback`).set(signedInAs(ADMIN)).expect(200);
  expect(filtered.body).toMatchObject({ total: 2, items: [{ version: 2 }, { version: 1 }] });
});

it('validates and returns the approved voucher buybacks by SKU', async () => {
  await approve('voucher', { settings: { ...DEFAULT_VOUCHER_POLICY, buybackBySkuVnd: { PREMIUM: -1 } } }).expect(400);
  const settings = { ...DEFAULT_VOUCHER_POLICY, buybackBySkuVnd: { PREMIUM: 4_600_000 } };
  await approve('voucher', { settings }).expect(201);
  const { body } = await request(app.getHttpServer()).get(`${URL}?name=voucher`).set(signedInAs(ADMIN)).expect(200);
  expect(body).toMatchObject({ items: [{ version: 1, settings }] });
  expect(await app.get(PoliciesFacade).findLatest('voucher')).toMatchObject({ version: 1, settings });
});
