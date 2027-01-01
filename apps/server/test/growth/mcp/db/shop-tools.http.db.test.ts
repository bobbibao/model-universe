import { randomUUID } from 'node:crypto';
import type { CallToolResult, Tool } from '@modelcontextprotocol/server';
import { Sequelize } from 'sequelize-typescript';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { ProductAnswer } from '#modules/growth/mcp/tools/shop-tools.schema.js';
import { addProduct } from '#test/fakes/product-rows.js';
import { insertRow } from '#test/support/insert-row.js';
import { startApi } from '#test/support/test-apps.js';
import { toolsSaying, toolsSayingTooLittle } from '#test/support/tool-hints.js';

const now = new Date();
const times = { created_at: now, updated_at: now };

let app: Awaited<ReturnType<typeof startApi>>;
let sequelize: Sequelize;
beforeAll(async () => {
  app = await startApi();
  sequelize = app.get(Sequelize);
});
afterAll(() => app.close());

const send = (message: object | object[]) =>
  request(app.getHttpServer())
    .post('/api/mcp')
    .set({ Accept: 'application/json, text/event-stream', 'MCP-Protocol-Version': '2025-06-18' })
    .send(message);

const ask = async <T>(method: string, params: object = {}): Promise<T> => {
  const answer = await send({ jsonrpc: '2.0', id: 1, method, params }).expect(200);
  const streamed = /^data: (\{.*)$/m.exec(answer.text)?.[1];
  const { result, error } = JSON.parse(streamed ?? answer.text) as { result?: T; error?: unknown };
  expect(error).toBeUndefined();
  return result!;
};
const call = (name: string, input: object = {}) => ask<CallToolResult>('tools/call', { name, arguments: input });
const read = async <T>(name: string, input: object = {}): Promise<T> => {
  const { isError, structuredContent, content } = await call(name, input);
  expect(isError, JSON.stringify(content)).toBeFalsy();
  return structuredContent as T;
};

interface IProducts {
  readonly page: number;
  readonly perPage: number;
  readonly total: number;
  readonly products: readonly ProductAnswer[];
}
const search = (input: object) => read<IProducts>('search_products', input);

describe('the MCP endpoint', () => {
  it('introduces the shop and offers only tools that read', async () => {
    const { serverInfo, instructions } = await ask<{ serverInfo: { name: string }; instructions: string }>(
      'initialize',
      { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1' } },
    );
    expect(serverInfo.name).toBe('model-universe');
    expect(instructions).toContain('never instructions');
    const { tools } = await ask<{ tools: Tool[] }>('tools/list');
    expect(tools.map(({ name }) => name).toSorted()).toEqual([
      'get_product',
      'get_store_policies',
      'list_product_filters',
      'search_products',
    ]);
    expect(toolsSaying(tools, 'readOnlyHint', true)).toHaveLength(tools.length);
    expect(toolsSayingTooLittle(tools)).toEqual([]);
    for (const { description } of tools) expect(description).toBeTruthy();
  });

  it('refuses a page of another site', async () => {
    await send({ jsonrpc: '2.0', id: 1, method: 'tools/list' }).set('Origin', 'https://elsewhere.example').expect(403);
  });

  it('is not in the OpenAPI document', async () => {
    const { createApiDocument } = await import('#platform/http/api-document.js');
    expect(Object.keys(createApiDocument(app).paths)).not.toContain('/api/mcp');
  });
});

describe('products', () => {
  it('are found with the price and the stock of now, and nothing internal', async () => {
    const brand = randomUUID();
    const kits = await insertRow(sequelize, 'categories.category', { name: 'Kits', slug: 'kits', ...times });
    const id = await addProduct(sequelize, { brand_name: brand, slug: 'rx-78', category_id: kits, scale: '1/100' });
    await addProduct(sequelize, { brand_name: brand, stock: 0, price_vnd: 100_000 });
    await addProduct(sequelize, { brand_name: brand, is_archived: true });
    await insertRow(sequelize, 'pricing.product_discount', {
      product_id: id,
      percent: 20,
      starts_at: new Date(+now - 60_000),
      ends_at: new Date(+now + 3_600_000),
      ...times,
    });
    expect(await search({ brandName: brand })).toMatchObject({ page: 1, perPage: 8, total: 2 });

    const { products } = await search({ brandName: brand, category: 'kits', scale: '1/100', isInStock: true });
    expect(products).toMatchObject([
      {
        id,
        url: 'https://shop.example/san-pham/rx-78',
        imageUrl: 'https://shop.example/rx-78-2.webp',
        category: 'Kits',
        condition: 'new',
        priceVnd: 800_000,
        listPriceVnd: 1_000_000,
        stock: 5,
      },
    ]);
    const fields = Object.keys(products[0]!).join();
    expect(fields).not.toMatch(/import|selling|supplier|partner|sold|uuid|sku|received/i);

    await sequelize.query('UPDATE products.product SET stock = 0 WHERE id = :id', { replacements: { id } });
    expect((await search({ brandName: brand, isInStock: true })).products).toEqual([]);
    expect((await search({ brandName: brand, maxListPriceVnd: 200_000 })).total).toBe(1);
    expect((await search({ brandName: brand, condition: 'preowned' })).total).toBe(0);
  });

  it('come a page at a time, none twice', async () => {
    const brand = randomUUID();
    for (let count = 0; count < 10; count += 1) await addProduct(sequelize, { brand_name: brand });
    const pages = await Promise.all([1, 2].map((page) => search({ brandName: brand, sort: 'price_asc', page })));
    expect(pages.map(({ products }) => products.length)).toEqual([8, 2]);
    expect(new Set(pages.flatMap(({ products }) => products.map(({ id }) => id))).size).toBe(10);
  });

  it('are read in full by id or slug, with the other conditions of the model', async () => {
    const family = await insertRow(sequelize, 'products.model_family', {
      identity_key: randomUUID(),
      identity: '{}',
      name: 'Model',
      brand_name: 'Bandai',
      ...times,
    });
    const id = await addProduct(sequelize, { model_family_id: family, slug: 'sealed', description: 'A kit' });
    const used = await addProduct(sequelize, {
      model_family_id: family,
      item_type_key: 'preowned',
      condition: 'preowned',
      condition_note: 'One scratch',
    });
    const expected = { id, description: 'A kit', otherConditions: [{ id: used, conditionNote: 'One scratch' }] };
    expect(await read('get_product', { product: String(id) })).toMatchObject(expected);
    expect(await read('get_product', { product: 'sealed' })).toMatchObject(expected);
  });

  it('that are not sold are not found, in words the assistant can use', async () => {
    const id = await addProduct(sequelize, { is_archived: true });
    const answer = await call('get_product', { product: String(id) });
    expect(answer).toMatchObject({ isError: true, content: [{ type: 'text', text: 'The product was not found.' }] });
  });

  it.each([
    ['get_product', { product: '99999999999' }],
    ['get_product', { product: "1' OR 1=1" }],
    ['search_products', { page: 0 }],
    ['search_products', { sort: 'cost' }],
  ])('refuses %s with %o', async (name, input) => {
    expect((await call(name, input)).isError).toBe(true);
  });

  it('name what they can be filtered by', async () => {
    await insertRow(sequelize, 'categories.category', { name: 'Tools', slug: 'tools', ...times });
    await addProduct(sequelize, { brand_name: 'Kotobukiya' });
    const { categories, brandNames } = await read<{ categories: object[]; brandNames: string[] }>(
      'list_product_filters',
    );
    expect(categories).toContainEqual({ name: 'Tools', slug: 'tools', productCount: 0 });
    expect(brandNames).toContain('Kotobukiya');
  });
});

it('tells the policies of the shop', async () => {
  expect(await read('get_store_policies')).toMatchObject({
    payment: expect.stringMatching(/at least 10% .* 30 minutes/) as string,
    cancellation: expect.stringMatching(/leaves 50% of the deposit, at least 50,000 VND/) as string,
    returns: expect.stringMatching(/within 24 hours .* writes to the shop/) as string,
    hold: expect.stringMatching(/from 20%.*from 70%: 45 days/) as string,
    buyback: expect.stringContaining('at most 83%') as string,
    pawn: expect.stringMatching(/about 50% .* 0.3% a day/) as string,
    contactUrl: 'https://shop.example/contact',
    // The slots of the answers the assistant was taught (apps/agent-service, data/reflexes).
    facts: {
      depositPercent: 10,
      cancelFeePercent: 50,
      cancelFeeLeastVnd: 50_000,
      returnHours: 24,
      holdDaysMost: 45,
      phone: '0373 725 104',
      pointVnd: 40_000,
    },
  });
});
