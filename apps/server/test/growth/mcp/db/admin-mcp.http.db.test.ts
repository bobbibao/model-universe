import { Sequelize } from 'sequelize-typescript';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import type { McpDto } from '#modules/growth/mcp/dto/mcp.dto.js';
import { signedInAs } from '#test/support/fake-actor.resolver.js';
import { startApi } from '#test/support/test-apps.js';

const ADMIN = signedInAs({ userId: 7, role: 'ADMIN' });
const AI_STAFF = signedInAs({ userId: 8, role: 'STAFF', scopes: ['ai'] });
const URL = '/api/v1/admin/mcp';

let app: Awaited<ReturnType<typeof startApi>>;
let sequelize: Sequelize;
beforeAll(async () => {
  app = await startApi();
  sequelize = app.get(Sequelize);
});
afterAll(() => app.close());
beforeEach(() => sequelize.query('TRUNCATE mcp.mcp_setting, mcp.mcp_tool_day'));

const http = () => request(app.getHttpServer());
const look = async () => (await http().get(URL).set(ADMIN).expect(200)).body as McpDto;
const change = (body: object, who = ADMIN) => http().put(URL).set(who).send(body);
const OPEN = { isOn: true, messageLimit: 600, closedTools: [], expectedVersion: 0 };
const ask = (method: string, params: object = {}) =>
  http()
    .post('/api/mcp')
    .set({ Accept: 'application/json, text/event-stream', 'MCP-Protocol-Version': '2025-06-18' })
    .send({ jsonrpc: '2.0', id: 1, method, params });

it('is on with every tool until somebody changes it', async () => {
  const { tools, days, ...rest } = await look();
  expect(rest).toEqual({
    ...{ isOn: true, messageLimit: 600, version: 0, minMessageLimit: 30, maxMessageLimit: 600 },
    address: 'https://shop.example/api/mcp',
  });
  expect(tools.map(({ name, isOn }) => [name, isOn]).toSorted()).toEqual([
    ['get_product', true],
    ['get_store_policies', true],
    ['list_product_filters', true],
    ['search_products', true],
  ]);
  expect(days).toHaveLength(30);
});

it('hides a tool that is off, and counts who still asks for it', async () => {
  await change({ ...OPEN, closedTools: ['get_store_policies'] }).expect(200);
  expect((await ask('tools/list')).text).not.toContain('get_store_policies');
  expect((await ask('tools/call', { name: 'get_store_policies', arguments: {} })).text).toMatch(/error/i);
  await ask('tools/call', { name: 'list_product_filters', arguments: {} }).expect(200);
  await ask('tools/call', { name: 'get_product', arguments: { product: '999999' } }).expect(200);

  await vi.waitFor(async () => {
    const { tools, days } = await look();
    const countsOf = (wanted: string) => {
      const { isOn, calls, errors, blocked } = tools.find(({ name }) => name === wanted)!;
      return { isOn, calls, errors, blocked };
    };
    expect(countsOf('get_store_policies')).toEqual({ isOn: false, calls: 0, errors: 0, blocked: 1 });
    expect(countsOf('list_product_filters')).toEqual({ isOn: true, calls: 1, errors: 0, blocked: 0 });
    // A product that does not exist is an answer of the shop.
    expect(countsOf('get_product')).toMatchObject({ calls: 1, errors: 0 });
    expect(days.at(-1)).toMatchObject({ calls: 2, errors: 0, blocked: 1 });
  });
});

it('closes the whole endpoint at once, and opens it again', async () => {
  await change({ ...OPEN, isOn: false }).expect(200);
  const refused = await ask('tools/list');
  expect([refused.status, (refused.body as { reason: string }).reason]).toEqual([503, 'MCP_CLOSED']);
  await change({ ...OPEN, expectedVersion: 1 }).expect(200);
  await ask('tools/list').expect(200);

  const [entries] = await sequelize.query(
    `SELECT actor_user_id AS "userId", diff->'isOn' AS "isOn" FROM audit.audit_event
      WHERE action = 'mcp.change' ORDER BY id DESC LIMIT 2`,
  );
  expect(entries).toEqual([
    { userId: 7, isOn: true },
    { userId: 7, isOn: false },
  ]);
});

it('refuses an old version, an unknown tool and a higher limit', async () => {
  await change({ ...OPEN, messageLimit: 100 }).expect(200);
  expect((await change({ ...OPEN, messageLimit: 50 })).body).toMatchObject({ reason: 'SETTINGS_CHANGED' });
  expect((await change({ ...OPEN, expectedVersion: 1, closedTools: ['pay'] })).body).toMatchObject({
    reason: 'UNKNOWN_TOOL',
  });
  await change({ ...OPEN, expectedVersion: 1, messageLimit: 601 }).expect(400);
  expect(await look()).toMatchObject({ messageLimit: 100, version: 1 });
});

it('is read by staff of the AI area, and changed by admins only', async () => {
  await http().get(URL).set(AI_STAFF).expect(200);
  await change(OPEN, AI_STAFF).expect(403);
  await http()
    .get(URL)
    .set(signedInAs({ userId: 9, role: 'STAFF' }))
    .expect(403);
  await http().get(URL).expect(401);
});
