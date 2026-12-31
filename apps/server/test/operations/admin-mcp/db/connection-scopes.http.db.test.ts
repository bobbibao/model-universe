import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { SCOPES_OF } from '#modules/operations/connections/index.js';
import { signedInAs } from '#test/support/fake-actor.resolver.js';
import { insertRow } from '#test/support/insert-row.js';
import { createToolsTestbed, type ToolsTestbed } from '../tools-testbed.js';

const URL = '/api/v1/admin/connections';
const USUAL = ['products:read', 'products:write', 'orders:read'];
interface IKnown {
  readonly id: number;
  readonly scopes: string[];
  readonly blockedScopes: string[];
}

let bed: ToolsTestbed;
beforeAll(async () => {
  bed = await createToolsTestbed();
});
afterAll(() => bed.app.close());

/** An admin with one connection of their own. */
const connect = async (scopes: readonly string[] = USUAL) => {
  const userId = await bed.addUser();
  const actor = signedInAs({ userId, role: 'ADMIN', hasStepUp: true });
  const withoutStepUp = signedInAs({ userId, role: 'ADMIN' });
  const tokens = await bed.connect({ actor, scopes });
  const look = async () => {
    const { body } = await bed.http().get(URL).set(actor).expect(200);
    const [known] = (body as { connections: IKnown[] }).connections;
    return known!;
  };
  const { id } = await look();
  const put = (wanted: readonly string[], expectedScopes: readonly string[], who = withoutStepUp) =>
    bed.http().put(`${URL}/${id}/scopes`).set(who).send({ scopes: wanted, expectedScopes });
  return { id, userId, actor, withoutStepUp, look, put, token: tokens.access_token, refresh: tokens.refresh_token };
};
const textOf = async (token: string, tool: string, input: object) =>
  (await bed.call(tool, input, token)).content[0]!.text;
const listOrders = { operation: 'AdminOrder.list', input: { perPage: 1 } };

it('leaves a connection as the person allowed it until somebody changes it', async () => {
  const { look, token } = await connect();
  expect(await look()).toMatchObject({ scopes: USUAL, blockedScopes: [] });
  expect((await bed.callTool(token, 'list_orders')).status).toBe(200);
});

it('holds an application to it from the next call on, in every tool, with a token it had before', async () => {
  const { id, userId, look, put, token, refresh } = await connect();
  expect(await textOf(token, 'read_orders', listOrders)).not.toContain('it lacks');
  await put(['products:read', 'products:write'], USUAL).expect(204);
  expect(await look()).toMatchObject({ scopes: USUAL, blockedScopes: ['orders:read'] });

  expect((await bed.callTool(token, 'list_orders')).status).toBe(403);
  expect(await textOf(token, 'read_orders', listOrders)).toContain('it lacks orders:read');
  expect(await textOf(token, 'get_connection', {})).not.toContain('orders:read');
  expect((await bed.callTool(token, 'list_shop_products')).status).toBe(200);
  // A new token of the same connection brings nothing back.
  const renewed = await bed.refresh(refresh);
  expect(renewed.status).toBe(200);
  expect((await bed.callTool(renewed.access_token, 'list_orders')).status).toBe(403);

  const [line] = await bed.readRows(
    `SELECT actor_user_id AS "userId", entity_id AS "id", diff FROM audit.audit_event
      WHERE action = 'connections.changeScopes' ORDER BY id DESC LIMIT 1`,
  );
  expect(line).toEqual({
    ...{ userId, id: String(id) },
    diff: { application: 'Claude Code', ofUserId: userId, opened: [], blocked: ['orders:read'] },
  });
});

it('opens again what the person had allowed, only after the password', async () => {
  const { actor, look, put, token } = await connect();
  await put([], USUAL).expect(204);
  expect((await bed.callTool(token, 'list_shop_products')).status).toBe(403);
  const { body: refused } = await put(USUAL, []).expect(403);
  expect(refused).toMatchObject({ reason: 'STEP_UP_REQUIRED' });
  expect((await bed.callTool(token, 'list_orders')).status).toBe(403);
  await put(USUAL, [], actor).expect(204);
  expect((await bed.callTool(token, 'list_orders')).status).toBe(200);
  expect(await look()).toMatchObject({ blockedScopes: [] });
});

it('never opens what nobody allowed when the application was connected', async () => {
  const { actor, look, put, token } = await connect();
  for (const more of [['orders:write'], ['customers:read'], ['my-orders:read']]) {
    const { body } = await put([...USUAL, ...more], USUAL, actor).expect(400);
    expect(body).toMatchObject({ reason: 'CONNECTION_SCOPES' });
  }
  // Who may change an area sees it too.
  await put(['products:write', 'orders:read'], USUAL, actor).expect(400);
  expect(await look()).toMatchObject({ scopes: USUAL, blockedScopes: [] });
  const asked = { operation: 'OrderShipment.refresh', input: { orderId: 1 }, idempotencyKey: randomUUID() };
  expect(await textOf(token, 'change_orders', asked)).toContain('it lacks orders:write');
});

it('does not do what was prepared before its area was blocked, nor say what came of it', async () => {
  const { actor, put, token } = await connect(['products:read', 'products:write']);
  const now = { created_at: new Date(), updated_at: new Date() };
  const addCategory = () =>
    insertRow(bed.sequelize, 'categories.category', { name: `Loại ${randomUUID()}`, slug: randomUUID(), ...now });
  const prepare = async () => {
    const input = { operation: 'AdminCategories.remove', input: { categoryId: await addCategory() } };
    return (JSON.parse(await textOf(token, 'prepare_change', input)) as { changeId: string }).changeId;
  };
  const [done, waiting] = [await prepare(), await prepare()];
  expect(await bed.call('confirm_products', { changeId: done }, token)).not.toHaveProperty('isError', true);
  await put(['products:read'], ['products:read', 'products:write']).expect(204);
  for (const changeId of [done, waiting])
    expect(await textOf(token, 'confirm_products', { changeId })).toContain('it lacks products:write');
  const left = await bed.readRows(
    `SELECT 1 FROM api_bridge.application_change WHERE id = :waiting AND started_at IS NULL`,
    { waiting },
  );
  expect(left).toHaveLength(1);
  // The person who opened it again within the ten minutes still wants it.
  await put(['products:read', 'products:write'], ['products:read'], actor).expect(204);
  expect(await bed.call('confirm_products', { changeId: waiting }, token)).not.toHaveProperty('isError', true);
});

it('hides personal data as soon as it is blocked', async () => {
  const { put, token } = await connect(['shop:read', 'customers:read']);
  const accounts = { operation: 'AdminAccount.list', input: { perPage: 50 } };
  expect(await textOf(token, 'read_accounts', accounts)).toContain('@example.com');
  await put(['shop:read'], ['shop:read', 'customers:read']).expect(204);
  const hidden = await textOf(token, 'read_accounts', accounts);
  expect(hidden).toContain('[ẩn]');
  expect(hidden).not.toContain('@example.com');
});

it('does not write over what somebody else chose meanwhile', async () => {
  const { put } = await connect();
  await put(['products:read'], USUAL).expect(204);
  const { body } = await put(['products:read', 'products:write'], USUAL).expect(409);
  expect(body).toMatchObject({ reason: 'SETTINGS_CHANGED' });
});

it('is for the person of the connection and the owner, on the site only', async () => {
  const [mine, theirs] = [await connect(), await connect(SCOPES_OF.admin)];
  await mine.put([], USUAL, theirs.withoutStepUp).expect(404);
  const staff = signedInAs({ userId: await bed.addUser('STAFF'), role: 'STAFF', scopes: ['ai', 'shop'] });
  await mine.put([], USUAL, staff).expect(403);
  const path = `${URL}/${mine.id}/scopes`;
  const body = { scopes: USUAL, expectedScopes: USUAL };
  await bed.http().put(path).send(body).expect(401);
  // Neither its own token nor one that may do everything opens the page.
  for (const token of [mine.token, theirs.token])
    await bed.http().put(path).set('Authorization', `Bearer ${token}`).send(body).expect(401);
  const input = { connectionId: mine.id, ...body };
  const asked = await textOf(theirs.token, 'prepare_change', { operation: 'AdminConnection.changeScopes', input });
  expect(asked).toContain('There is no operation');

  await mine.put([], USUAL, bed.owner).expect(204);
  expect((await bed.callTool(mine.token, 'list_orders')).status).toBe(403);
  // One that ended has nothing to change.
  await bed.http().delete(`${URL}/${mine.id}`).set(bed.owner).expect(204);
  const { body: ended } = await mine.put(USUAL, [], bed.owner).expect(404);
  expect(ended).toMatchObject({ reason: 'CONNECTION_ENDED' });
});
