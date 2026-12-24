import { randomUUID } from 'node:crypto';
import { Controller, Get, Module, Param } from '@nestjs/common';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { AUDIT_LOG, type IAuditLog } from '#common/application/audit-log.interface.js';
import { INCIDENT_LOG, type IIncident, type IIncidentLog } from '#common/application/incident-log.interface.js';
import { AuditFacade } from '#modules/operations/audit/index.js';
import { Public } from '#platform/auth/access.decorator.js';
import { signedInAs } from '#test/support/fake-actor.resolver.js';
import { startApi } from '#test/support/test-apps.js';

const customer = signedInAs({ userId: 1, role: 'USER' });
const staff = signedInAs({ userId: 8, role: 'STAFF' });
const admin = signedInAs({ userId: 9, role: 'ADMIN' });

@Controller({ path: 'failing', version: '1' })
class FailingController {
  @Get(':message')
  @Public()
  fail(@Param('message') message: string) {
    throw new Error(message);
  }
}
@Module({ controllers: [FailingController] })
class FailingModule {}

let app: Awaited<ReturnType<typeof startApi>>;
let sequelize: Sequelize;
beforeAll(async () => {
  app = await startApi({ imports: [FailingModule] });
  app.useLogger(false);
  sequelize = app.get(Sequelize);
  await sequelize.query(
    `INSERT INTO identity."user" (id, email, password_hash, first_name, last_name, created_at, updated_at)
     VALUES (9, '9@test.example', '-', 'Bảo', 'Lê', now(), now())`,
  );
});
afterAll(() => app.close());

const http = () => request(app.getHttpServer());
const get = (path: string) => http().get(`/api/v1/admin/${path}`).set(admin);
const setStatus = (id: number, status: string) =>
  http().put(`/api/v1/admin/incidents/${id}/status`).set(admin).set('Idempotency-Key', randomUUID()).send({ status });

interface IPageBody<T> {
  readonly items: T[];
  readonly total: number;
}
interface IGroup {
  readonly id: number;
  readonly status: string;
  readonly incidentCount: number;
  readonly latest: { readonly reference: string; readonly where: string; readonly message: string };
}
const find = async (reference: string): Promise<IGroup | undefined> => {
  const answer = await get(`incidents?reference=${reference}`).expect(200);
  return (answer.body as IPageBody<IGroup>).items[0];
};
/** Incidents are saved after the answer. */
const eventually = <T>(work: () => Promise<T>): Promise<T> => vi.waitFor(work, { timeout: 10_000 });
const saved = (reference: string): Promise<IGroup> =>
  eventually(async () => {
    const group = await find(reference);
    expect(group).toBeDefined();
    return group!;
  });
const report = async (facts: Partial<IIncident> = {}): Promise<IGroup> => {
  const log = app.get<IIncidentLog>(INCIDENT_LOG);
  return saved(log.report({ source: 'api', where: 'GET /example', message: 'Failed', ...facts }));
};
const alerts = async (where: string) => {
  const rows = await sequelize.query(`SELECT 1 FROM outbox.messages WHERE payload::text LIKE :pattern`, {
    replacements: { pattern: `%"${where}"%` },
    type: QueryTypes.SELECT,
  });
  return rows.length;
};

describe('the audit log', () => {
  const record = (entityId: number, action = 'orders.cancel') =>
    sequelize.transaction((transaction) =>
      app
        .get<IAuditLog>(AUDIT_LOG)
        .record({ actorUserId: 9, action, entityType: 'order', entityId, details: { reason: 'Late' } }, transaction),
    );
  const list = async (query: string) =>
    (await get(`audit/events?${query}`).expect(200)).body as IPageBody<{ id: number; entityId: string }>;

  it('names who did what, the latest first, in pages that never overlap', async () => {
    for (const orderId of [41, 42, 43]) await record(orderId);
    await record(42, 'orders.confirm');
    const [first, second] = [await list('action=cancel&perPage=2'), await list('action=cancel&perPage=2&page=2')];
    expect(first.total).toBe(3);
    expect([...first.items, ...second.items].map(({ entityId }) => entityId)).toEqual(['43', '42', '41']);
    expect(first.items[0]).toMatchObject({
      actorType: 'user',
      actorUserId: 9,
      actorName: 'Bảo Lê',
      action: 'orders.cancel',
      entityType: 'order',
      outcome: 'success',
      details: { reason: 'Late' },
    });
  });

  it('is filtered by what, whom and when', async () => {
    expect((await list('entityType=order&entityId=42')).total).toBe(2);
    expect((await list('action=orders.confirm&actorUserId=9&outcome=success')).total).toBe(1);
    expect((await list('actorUserId=10')).total).toBe(0);
    // A typed % is that character.
    expect((await list('action=%25')).total).toBe(0);
    expect((await list('from=2020-01-01')).total).toBeGreaterThan(0);
    expect((await list('to=2020-01-01')).total).toBe(0);
    expect((await get('audit/events?outcome=maybe')).status).toBe(400);
  });

  it('proves that nobody changed it', async () => {
    await report();
    expect((await get('audit/check').expect(200)).body).toEqual({ events: null, incidents: null });
    // Only somebody who may switch the triggers off can do this.
    await sequelize.query(`
      ALTER TABLE audit.audit_event DISABLE TRIGGER USER;
      UPDATE audit.audit_event SET entity_id = '999' WHERE id = 2;`);
    expect((await get('audit/check').expect(200)).body).toMatchObject({
      events: { id: 2, occurredAt: expect.any(String) as string },
      incidents: null,
    });
    await sequelize.query(`
      UPDATE audit.audit_event SET entity_id = '42' WHERE id = 2;
      ALTER TABLE audit.audit_event ENABLE TRIGGER USER;`);
  });

  it('has a table ready for the next month', async () => {
    await sequelize.query('SELECT audit.ensure_partitions(CAST(:day AS date))', {
      replacements: { day: '2031-01-01' },
    });
    await app.get(AuditFacade).prepareMonths();
    await app.get(AuditFacade).prepareMonths();
    const [ready] = await sequelize.query<{ isReady: boolean }>(
      `SELECT to_regclass('audit.incident' || to_char(now() AT TIME ZONE 'UTC' + interval '1 month', '_YYYY_MM'))
                IS NOT NULL AS "isReady"`,
      { type: QueryTypes.SELECT },
    );
    expect(ready).toEqual({ isReady: true });
  });
});

describe('a failure of the server', () => {
  it('is found by the reference the customer got', async () => {
    const answer = await http().get('/api/v1/failing/broken?email=a@b.example');
    expect(answer.status).toBe(500);
    const { reference } = answer.body as { reference: string };
    const group = await saved(reference);
    expect(group).toMatchObject({
      status: 'open',
      incidentCount: 1,
      latest: { reference, source: 'api', where: 'GET /api/v1/failing/broken', message: 'broken', status: 500 },
    });
  });

  it('alerts the shop once an hour for each kind, and counts every case', async () => {
    const where = 'GET /repeated';
    await Promise.all(Array.from({ length: 5 }, (_, index) => report({ where, message: `Order ${index} failed` })));
    const group = await report({ where, message: 'Order 9 failed' });
    expect(group.incidentCount).toBe(6);
    expect(await alerts(where)).toBe(1);
    const cases = await get(`incidents/${group.id}/cases?perPage=4&page=2`).expect(200);
    expect((cases.body as IPageBody<unknown>).items).toHaveLength(2);

    await sequelize.query(
      `UPDATE audit.incident_group SET first_seen_at = first_seen_at - interval '2 hours',
              last_seen_at = last_seen_at - interval '2 hours' WHERE id = :id`,
      { replacements: { id: group.id } },
    );
    await report({ where, message: 'Order 10 failed' });
    expect(await alerts(where)).toBe(2);
  });

  it('opens again when it comes back after it was resolved, and stays quiet when it is ignored', async () => {
    const where = 'GET /flaky';
    const { id } = await report({ where });
    expect((await setStatus(id, 'resolved')).body).toMatchObject({ id, status: 'resolved' });
    expect((await report({ where })).status).toBe('open');
    await setStatus(id, 'ignored');
    await sequelize.query(
      `UPDATE audit.incident_group SET first_seen_at = first_seen_at - interval '2 hours',
              last_seen_at = last_seen_at - interval '2 hours' WHERE id = :id`,
      { replacements: { id } },
    );
    expect(await report({ where })).toMatchObject({ status: 'ignored', incidentCount: 3 });
    expect(await alerts(where)).toBe(1);

    const changes = (await get(`audit/events?entityType=incident_group&entityId=${id}`)).body as IPageBody<unknown>;
    expect(changes.items).toMatchObject([
      { details: { from: 'open', to: 'ignored' } },
      { details: { from: 'open', to: 'resolved' } },
    ]);
    expect((await setStatus(999_999, 'resolved')).status).toBe(404);
    expect((await setStatus(id, 'gone')).status).toBe(400);
  });
});

describe('a failure in the browser', () => {
  const send = (body: object, address = '203.0.113.7') =>
    http().post('/api/v1/client-errors').set('X-Forwarded-For', address).send(body);

  it('is kept under the reference the page showed, without what the address of the page holds', async () => {
    const body = { message: 'x is not a function', page: '/vi/reset?token=secret', code: 'PAGE_ERROR', ref: 'QWERTY' };
    const answer = await send(body).set(customer);
    expect(answer.status).toBe(204);
    const { id, latest } = await saved('QWERTY');
    expect(latest).toMatchObject({
      source: 'browser',
      where: '/vi/reset',
      code: 'PAGE_ERROR',
      userId: 1,
      role: 'USER',
    });

    // Somebody else sends the same reference: the case is kept under another one.
    await send(body);
    await eventually(async () => {
      expect((await get(`incidents/${id}/cases`)).body).toMatchObject({ total: 2 });
    });
    const cases = (await get(`incidents/${id}/cases`)).body as IPageBody<{ reference: string }>;
    expect(new Set(cases.items.map(({ reference }) => reference)).size).toBe(2);
  });

  it('is dropped without a word above the limit', async () => {
    for (let index = 0; index < 22; index++)
      expect((await send({ message: 'Loop', page: '/loop' }, '198.51.100.9')).status).toBe(204);
    const [row] = await eventually(async () => {
      const rows = await sequelize.query<{ count: number }>(
        `SELECT count(*)::integer AS count FROM audit.incident WHERE details->>'where' = '/loop'`,
        { type: QueryTypes.SELECT },
      );
      expect(rows[0]!.count).toBeGreaterThanOrEqual(20);
      return rows;
    });
    expect(row!.count).toBe(20);
  });

  it('needs a message', async () => {
    expect((await send({ page: '/vi' })).status).toBe(400);
  });
});

describe('access', () => {
  it.each([
    ['get', 'audit/events'],
    ['get', 'audit/check'],
    ['get', 'incidents'],
    ['get', 'incidents/1/cases'],
    ['put', 'incidents/1/status'],
  ] as const)('%s %s is only for an admin', async (method, path) => {
    const ask = (person: Record<string, string>) => http()[method](`/api/v1/admin/${path}`).set(person);
    expect((await ask({})).status).toBe(401);
    expect((await ask(customer)).status).toBe(403);
    expect((await ask(staff)).status).toBe(403);
  });
});
