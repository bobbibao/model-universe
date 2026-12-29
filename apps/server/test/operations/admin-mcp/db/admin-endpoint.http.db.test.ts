import { afterAll, beforeAll, expect, it } from 'vitest';
import { RateLimiterFactory } from '#platform/http/rate-limiter.factory.js';
import { type ConnectionsTestbed, createConnectionsTestbed } from '../../connections/connections-testbed.js';

let bed: ConnectionsTestbed;
let token: string;
beforeAll(async () => {
  bed = await createConnectionsTestbed();
  ({ access_token: token } = await bed.connect());
});
afterAll(() => bed.app.close());

const read = (text: string): unknown =>
  (JSON.parse(/^data: (\{.*)$/m.exec(text)?.[1] ?? text) as { readonly result: unknown }).result;
const toolsOf = async (path: string, headers: Record<string, string> = {}) => {
  const answer = await bed
    .http()
    .post(path)
    .set({ Accept: 'application/json, text/event-stream', 'MCP-Protocol-Version': '2025-06-18', ...headers })
    .send({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} })
    .expect(200);
  return (read(answer.text) as { tools: { name: string }[] }).tools.map(({ name }) => name).toSorted();
};

it('has its own tools, and so has the endpoint for everybody', async () => {
  expect(await toolsOf('/api/mcp/admin', { Authorization: `Bearer ${token}` })).toEqual([
    ...['add_product', 'change_shop', 'confirm_change', 'edit_product', 'find_operation', 'get_connection'],
    ...['get_order', 'get_shop_product', 'get_stock_history', 'keep_photo', 'list_catalog_choices', 'list_orders'],
    ...['list_proposals', 'list_shop_products', 'prepare_change', 'propose_price', 'propose_stock_change'],
    ...['read_shop', 'undo_change'],
  ]);
  const everybody = ['get_product', 'get_store_policies', 'list_product_filters', 'search_products'];
  expect(await toolsOf('/api/mcp')).toEqual(everybody);
  // A token changes nothing there.
  expect(await toolsOf('/api/mcp', { Authorization: `Bearer ${token}` })).toEqual(everybody);
});

it('does not run a tool of the other endpoint', async () => {
  expect((await bed.callTool(token, 'search_products')).text).toMatch(/not found|unknown/i);
  const answer = await bed
    .http()
    .post('/api/mcp')
    .set({ Accept: 'application/json, text/event-stream', 'MCP-Protocol-Version': '2025-06-18' })
    .send({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'get_connection', arguments: {} } });
  expect(answer.text).toMatch(/not found|unknown/i);
});

it('tells an application what its connection may do', async () => {
  const { text } = await bed.callTool(token).expect(200);
  const { structuredContent } = read(text) as { structuredContent: { endsAt: string } };
  expect(structuredContent).toMatchObject({
    application: 'Claude Code',
    scopes: ['products:read', 'products:write', 'orders:read'],
  });
  expect(Date.parse(structuredContent.endsAt) - Date.now()).toBeGreaterThan(89 * 86_400_000);
});

it('slows down one connection that asks too often, and no other', async () => {
  const { access_token: wild } = await bed.connect();
  const { access_token: calm } = await bed.connect();
  const [last] = await bed.readRows<{ id: number }>('SELECT max(id) - 1 AS id FROM connections.connection');
  const limiter = bed.app
    .get(RateLimiterFactory, { strict: false })
    .create({ keyPrefix: 'connected', points: 300, duration: 900 });
  await limiter.consume(String(last!.id), 300);
  expect((await bed.callTool(wild)).text).toMatch(/asked too often/);
  expect((await bed.callTool(calm)).text).not.toMatch(/asked too often/);
});
