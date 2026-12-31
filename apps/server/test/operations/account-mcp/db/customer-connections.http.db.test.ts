import { randomUUID } from 'node:crypto';
import type { Tool } from '@modelcontextprotocol/server';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { connectionAllowedEvent } from '#events/connections.events.js';
import { SCOPES_OF } from '#modules/operations/connections/index.js';
import { AnnounceConnectionAllowedHandler } from '#modules/operations/notifications/application/announcements/operations/announce-connection-allowed.handler.js';
import { signedInAs } from '#test/support/fake-actor.resolver.js';
import { toolsSaying, toolsSayingTooLittle } from '#test/support/tool-hints.js';
import { ACCOUNT_RESOURCE, SHOP } from '../../connections/connections-testbed.js';
import { type AccountTestbed, createAccountTestbed } from '../account-testbed.js';

const URL = '/api/v1/connections';

interface IOwnList {
  readonly isOn: boolean;
  readonly address: string;
  readonly connections: { readonly id: number; readonly application: string; readonly scopes: string[] }[];
}

let bed: AccountTestbed;
beforeAll(async () => {
  bed = await createAccountTestbed();
});
afterAll(() => bed.app.close());

const addCustomer = async () => {
  const userId = await bed.addUser('USER');
  return { userId, actor: signedInAs({ userId, role: 'USER' }) };
};
const list = async (actor: Record<string, string>) =>
  (await bed.http().get(URL).set(actor).expect(200)).body as IOwnList;
const statusAt = async (token: string, audience: 'admin' | 'shop') =>
  (await bed.callTool(token, 'nothing', { audience })).status;
const listTools = async (token: string) => {
  const { text } = await bed
    .http()
    .post('/api/mcp/account')
    .set({ Accept: 'application/json, text/event-stream', 'MCP-Protocol-Version': '2025-06-18' })
    .set('Authorization', `Bearer ${token}`)
    .send({ jsonrpc: '2.0', id: 1, method: 'tools/list' })
    .expect(200);
  const message = /^data: (\{.*)$/m.exec(text)?.[1] ?? text;
  return (JSON.parse(message) as { result: { tools: Tool[] } }).result.tools;
};
const toolsOf = async (token: string) => (await listTools(token)).map(({ name }) => name).sort();

describe('signing in', () => {
  it('says which account it is about, and gives a connection the customer sees and ends', async () => {
    const { actor, userId } = await addCustomer();
    const browser = bed.openBrowser('shop.example', actor, 'shop');
    const { location, requestId } = await browser.ask();
    expect(location).toBe(`${SHOP}/vi/account/connections/allow/${requestId}`);
    const { body: asked } = await browser.look(requestId);
    const [person] = await bed.readRows<{ email: string }>('SELECT email FROM identity."user" WHERE id = :userId', {
      userId,
    });
    expect(asked).toMatchObject({ application: 'Claude Code', account: person!.email, scopes: [...SCOPES_OF.shop] });

    const token = await bed.connectCustomer(userId, ['my-orders:read']);
    const { connections, ...shown } = await list(actor);
    expect(shown).toEqual({ isOn: true, address: ACCOUNT_RESOURCE });
    expect(connections).toMatchObject([{ application: 'Claude Code', scopes: ['my-orders:read'] }]);
    expect(await statusAt(token, 'shop')).toBe(200);

    const { actor: somebody } = await addCustomer();
    expect((await list(somebody)).connections).toEqual([]);
    await bed.http().delete(`${URL}/${connections[0]!.id}`).set(somebody).expect(404);
    expect(await statusAt(token, 'shop')).toBe(200);
    await bed.http().delete(`${URL}/${connections[0]!.id}`).set(actor).expect(204);
    expect(await statusAt(token, 'shop')).toBe(401);
  });

  it('keeps customers and admins apart', async () => {
    const { userId, actor } = await addCustomer();
    const customer = await bed.connectCustomer(userId);
    const { access_token: admin } = await bed.connect();
    expect([await statusAt(customer, 'admin'), await statusAt(admin, 'shop')]).toEqual([401, 401]);
    expect([await statusAt(customer, 'shop'), await statusAt(admin, 'admin')]).toEqual([200, 200]);
    // The owner sees how many customers there are, and nobody of them.
    const { body } = await bed.http().get('/api/v1/admin/connections').set(bed.owner).expect(200);
    const shown = body as { customerCount: number; connections: { scopes: string[] }[] };
    expect(shown.customerCount).toBeGreaterThan(0);
    expect(shown.connections.flatMap(({ scopes }) => scopes).join()).not.toContain('my-');

    // The consent page of one side does not answer a request of the other.
    const asCustomer = bed.openBrowser('shop.example', actor, 'shop');
    const { requestId } = await asCustomer.ask(undefined, { resource: `${SHOP}/api/mcp/admin` });
    expect((await asCustomer.look(requestId)).status).toBe(404);
    expect((await asCustomer.allow(requestId)).status).toBe(404);
    const { requestId: ofShop } = await asCustomer.ask();
    await asCustomer.send('get', `/api/v1/admin/connections/requests/${ofShop}`).then(({ status }) => {
      expect(status).toBe(403);
    });
  });

  it('gives a customer no right of an admin', async () => {
    const { actor } = await addCustomer();
    const browser = bed.openBrowser('shop.example', actor, 'shop');
    const { requestId } = await browser.ask(undefined, { scope: 'my-orders:read orders:read' });
    expect((await browser.look(requestId)).body).toMatchObject({ scopes: ['my-orders:read'] });
    expect((await browser.allow(requestId, ['orders:read'])).status).toBe(400);
  });

  it('is over when the password changed', async () => {
    const { userId } = await addCustomer();
    const token = await bed.connectCustomer(userId);
    await bed.sequelize.query('UPDATE identity."user" SET session_version = session_version + 1 WHERE id = :userId', {
      replacements: { userId },
    });
    expect(await statusAt(token, 'shop')).toBe(401);
  });

  it('is no key to the API of the site', async () => {
    const { userId } = await addCustomer();
    const token = await bed.connectCustomer(userId);
    await bed.http().get('/api/v1/orders').set('Authorization', `Bearer ${token}`).expect(401);
  });

  it('tells the customer of a new connection, and not the admins', async () => {
    const { userId } = await addCustomer();
    const event = connectionAllowedEvent.of({
      ...{ connectionId: 78, userId, audience: 'shop', application: 'ChatGPT', returnHost: 'chatgpt.com' },
      scopes: ['my-orders:read'],
    });
    await bed.app.get(AnnounceConnectionAllowedHandler, { strict: false }).handle({
      ...{ id: randomUUID(), occurredAt: new Date(), type: connectionAllowedEvent.type },
      payload: event.payload,
    });
    const notices = await bed.readRows(
      `SELECT kind, details FROM notifications.commerce_notification WHERE user_id = :userId`,
      { userId },
    );
    expect(notices).toEqual([
      { kind: 'connection_allowed', details: { application: 'ChatGPT', returnHost: 'chatgpt.com' } },
    ]);
    expect(await bed.readRows(`SELECT 1 FROM notifications.admin_notification WHERE subject LIKE 'ChatGPT%'`)).toEqual(
      [],
    );
  });
});

it('offers tools that say honestly whether they change something', async () => {
  const { userId } = await addCustomer();
  const tools = await listTools(await bed.connectCustomer(userId));
  expect(toolsSayingTooLittle(tools)).toEqual([]);
  expect(toolsSaying(tools, 'readOnlyHint', false)).toEqual([
    'change_shop',
    'confirm_change',
    'keep_photo',
    'pay_order',
  ]);
  expect(toolsSaying(tools, 'destructiveHint', true)).toEqual(['change_shop', 'confirm_change']);
});

describe('the switches of the owner', () => {
  const USUAL = [
    ...['confirm_change', 'follow_order', 'get_product', 'get_store_policies', 'list_product_filters', 'my_orders'],
    ...['my_points', 'pay_order', 'prepare_order', 'price_cart', 'return_order', 'search_products', 'spend_points'],
  ];
  const BRIDGE = ['change_shop', 'find_operation', 'keep_photo', 'prepare_change', 'read_shop'];

  it('close the bridge and leave the usual tools', async () => {
    const { userId } = await addCustomer();
    const token = await bed.connectCustomer(userId);
    expect(await toolsOf(token)).toEqual([...USUAL, ...BRIDGE].sort());
    await bed.turn(false, 'shop-bridge');
    expect(await toolsOf(token)).toEqual(USUAL);
    const closed = await bed.callTool(token, 'read_shop', {
      input: { operation: 'Order.list' },
      audience: 'shop',
    });
    expect(closed.text).toMatch(/not found|unknown tool/i);
    expect(await bed.call(token, 'my_orders')).toMatchObject({ isError: false });
    await bed.turn(true, 'shop-bridge');
    expect(await bed.read(token, 'Order.list')).toMatchObject({ isError: false });
  });

  it('stop all customers at once, and no admin', async () => {
    const { userId, actor } = await addCustomer();
    const token = await bed.connectCustomer(userId);
    const { access_token: admin } = await bed.connect();
    await bed.turn(false, 'shop');
    expect(await statusAt(token, 'shop')).toBe(404);
    expect(await statusAt(admin, 'admin')).toBe(200);
    expect(await list(actor)).toMatchObject({ isOn: false });
    const { location } = await bed.openBrowser('shop.example', actor, 'shop').ask();
    expect(location).toContain('error=');

    await bed.turn(true, 'shop');
    await bed.turn(false, 'admin');
    expect(await statusAt(token, 'shop')).toBe(200);
    expect(await statusAt(admin, 'admin')).toBe(404);
    await bed.turn(true, 'admin');
  });
});
