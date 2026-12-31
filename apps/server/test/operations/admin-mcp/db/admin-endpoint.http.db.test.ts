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
interface ITool {
  readonly name: string;
  readonly inputSchema: { readonly properties: Record<string, unknown>; readonly required: readonly string[] };
  readonly _meta?: Record<string, unknown>;
}
const listTools = async (path: string, headers: Record<string, string> = {}) => {
  const answer = await bed
    .http()
    .post(path)
    .set({ Accept: 'application/json, text/event-stream', 'MCP-Protocol-Version': '2025-06-18', ...headers })
    .send({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} })
    .expect(200);
  return (read(answer.text) as { readonly tools: readonly ITool[] }).tools;
};
const toolsOf = async (path: string, headers?: Record<string, string>) =>
  (await listTools(path, headers)).map(({ name }) => name).toSorted();

it('has its own tools, and so has the endpoint for everybody', async () => {
  expect(await toolsOf('/api/mcp/admin', { Authorization: `Bearer ${token}` })).toEqual([
    ...['add_product', 'change_accounts', 'change_assistant', 'change_money', 'change_orders'],
    ...['change_product_pictures', 'change_products', 'change_promotions'],
    ...['confirm_accounts', 'confirm_assistant', 'confirm_money', 'confirm_orders', 'confirm_products'],
    ...['confirm_promotions', 'confirm_trade', 'edit_product', 'find_operation'],
    ...['get_connection', 'get_order', 'get_shop_product', 'get_stock_history', 'keep_photo'],
    ...['list_catalog_choices', 'list_orders', 'list_proposals', 'list_shop_products', 'prepare_change'],
    ...['propose_price', 'propose_stock_change'],
    ...['read_accounts', 'read_assistant', 'read_money', 'read_orders', 'read_products', 'read_promotions'],
    ...['read_trade', 'undo_change', 'upload_product_images'],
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

// ChatGPT stops a call by itself when a file goes into a field that is not declared like this.
it('declares attached pictures the way ChatGPT hands files to a tool', async () => {
  const tools = await listTools('/api/mcp/admin', { Authorization: `Bearer ${token}` });
  const keep = tools.find(({ name }) => name === 'keep_photo')!;
  expect(keep._meta).toEqual({ 'openai/fileParams': ['photo'] });
  // A photo or a link: which one is there, the shop checks itself.
  expect(keep.inputSchema.required.toSorted()).toEqual(['idempotencyKey', 'purpose']);
  const upload = tools.find(({ name }) => name === 'upload_product_images')!;
  expect(upload._meta).toEqual({ 'openai/fileParams': ['images'] });
  expect(upload.inputSchema.required).toEqual(['images']);
  const { type, items } = upload.inputSchema.properties.images as {
    readonly type: string;
    readonly items: { readonly type: string; readonly required: string[]; readonly properties: object };
  };
  expect([type, items.type]).toEqual(['array', 'object']);
  expect(items.required.toSorted()).toEqual(['download_url', 'file_id']);
  expect(Object.keys(items.properties).toSorted()).toEqual(['download_url', 'file_id', 'file_name', 'mime_type']);
  for (const property of Object.values(items.properties)) expect(property).toMatchObject({ type: 'string' });
  // Any of these in the schema of a file, and ChatGPT refuses the tool without a word.
  expect(JSON.stringify(items)).not.toMatch(/"(default|anyOf|oneOf|nullable|\$ref)"/);
  const { description, ...photo } = keep.inputSchema.properties.photo as Record<string, unknown>;
  expect(description).toMatch(/attached here/);
  expect(photo).toEqual(items);
});
