import { randomUUID } from 'node:crypto';
import { Sequelize } from 'sequelize-typescript';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { IPage } from '#common/application/page.interface.js';
import type { IShelfModelPage } from '#modules/catalog/products/application/search/queries/list-shelf-by-model/list-shelf-by-model.query.js';
import type { IShelfPage } from '#modules/catalog/products/application/search/queries/list-shelf/list-shelf.query.js';
import type { IRelatedProductView } from '#modules/catalog/products/application/search/queries/list-related-products/list-related-products.query.js';
import type {
  IProductCard,
  IProductPageView,
} from '#modules/catalog/products/application/search/queries/product-card.view.js';
import { addProduct } from '#test/fakes/product-rows.js';
import { signedInAs } from '#test/support/fake-actor.resolver.js';
import { insertRow } from '#test/support/insert-row.js';
import { startApi } from '#test/support/test-apps.js';

const customer = signedInAs({ userId: 1, role: 'USER' });
const staff = signedInAs({ userId: 8, role: 'STAFF' });
const now = new Date();
const times = { created_at: now, updated_at: now };

let app: Awaited<ReturnType<typeof startApi>>;
let sequelize: Sequelize;
let box: number;
let dentedBox: number;
let kits: number;
const add = (columns: object = {}) => addProduct(sequelize, { ...columns });
const addFamily = () =>
  insertRow(sequelize, 'products.model_family', {
    identity_key: randomUUID(),
    identity: '{}',
    name: 'Model',
    brand_name: 'Bandai',
    ...times,
  });

beforeAll(async () => {
  app = await startApi();
  sequelize = app.get(Sequelize);
  await sequelize.query(
    `INSERT INTO identity."user" (id, email, password_hash, first_name, last_name, created_at, updated_at)
     VALUES (9, 'partner@test.example', '-', 'Test', 'Partner', now(), now())`,
  );
  await sequelize.query(
    `INSERT INTO marketplace.partner_profile
       (id, user_id, request_key, request_digest, application, current_evidence_ids, created_at, updated_at)
     VALUES (7, 9, '-', '-', '{}', '[]', now(), now())`,
  );
  const node = { name_en: '-', selectable: true, ...times };
  box = await insertRow(sequelize, 'products.condition_node', { ...node, key: 'box', name_vi: 'Hộp' });
  dentedBox = await insertRow(sequelize, 'products.condition_node', {
    ...node,
    key: 'dented',
    name_vi: 'Móp hộp',
    parent_id: box,
  });
  kits = await insertRow(sequelize, 'categories.category', { name: 'Kits', slug: 'kits', ...times });
});
afterAll(() => app.close());

const read = async <T>(path: string, person: Partial<ReturnType<typeof signedInAs>> = {}): Promise<T> => {
  const answer = await request(app.getHttpServer()).get(`/api/v1/${path}`).set(person);
  expect(answer.status, JSON.stringify(answer.body)).toBe(200);
  return answer.body as T;
};
const listed = async (query: string) =>
  (await read<IPage<IProductCard>>(`products?perPage=100&${query}`)).items.map(({ id }) => id);

describe('the products of the shop', () => {
  it('are only those on sale, each with the price of today and nothing internal', async () => {
    const brand = randomUUID();
    const id = await add({ brand_name: brand, category_id: kits, condition_node_ids: JSON.stringify([dentedBox]) });
    for (const hidden of [{ is_archived: true }, { inventory_status: 'quarantine' }, { listing_status: 'review' }])
      await add({ ...hidden, brand_name: brand });
    await add({ catalog_canonical_id: id, brand_name: brand });
    await insertRow(sequelize, 'pricing.product_discount', {
      product_id: id,
      percent: 20,
      starts_at: new Date(+now - 60_000),
      ends_at: new Date(+now + 3_600_000),
      ...times,
    });
    const { items, total } = await read<IPage<IProductCard>>(`products?brandName=${brand}`);
    expect(total).toBe(1);
    expect(items).toMatchObject([
      {
        id,
        listPriceVnd: 1_000_000,
        salePriceVnd: 800_000,
        discountPercent: 20,
        category: { id: kits, slug: 'kits' },
        conditionLabels: ['Hộp / Móp hộp'],
      },
    ]);
    for (const field of ['importPriceVnd', 'sellingPriceVnd', 'receivedAt', 'supplierId', 'buybackPriceVnd'])
      expect(items[0]).not.toHaveProperty(field);
  });

  it('are found by every filter', async () => {
    const brand = randomUUID();
    const of = (query: string) => listed(`brandName=${brand}&sort=price_asc&${query}`);
    const family = await addFamily();
    const plain = await add({ brand_name: brand, price_vnd: 100_000, stock: 0, scale: '1/60' });
    const used = await add({
      brand_name: brand,
      price_vnd: 200_000,
      model_family_id: family,
      item_type_key: 'preowned',
      condition: 'preowned',
      condition_node_ids: JSON.stringify([dentedBox]),
      category_id: kits,
      is_featured: true,
    });
    const defective = await add({
      brand_name: brand,
      price_vnd: 300_000,
      condition: 'defective',
      assembly_state: 'assembled',
      partner_id: 7,
    });
    expect(await of('')).toEqual([plain, used, defective]);
    expect(await of('itemType=new')).toEqual([plain]);
    expect(await of('itemType=preowned')).toEqual([used, defective]);
    expect(await of('itemType=new&itemType=preowned')).toEqual([plain, used, defective]);
    expect(await of(`conditionNodeId=${box}`)).toEqual([used]);
    expect(await of('conditionType=defective')).toEqual([defective]);
    expect(await of('category=kits')).toEqual([used]);
    expect(await of('category=unknown')).toEqual([]);
    expect(await of('scale=1/60')).toEqual([plain]);
    expect(await of('assemblyState=assembled')).toEqual([defective]);
    expect(await of('partnerId=7')).toEqual([defective]);
    expect(await of('isInStock=true')).toEqual([used, defective]);
    expect(await of('isFeatured=true')).toEqual([used]);
    expect(await of('minListPriceVnd=150000&maxListPriceVnd=250000')).toEqual([used]);
    for (const wrong of ['itemType=other', 'conditionNodeId=999999', 'sort=cost', 'perPage=101', 'minListPriceVnd=x'])
      await request(app.getHttpServer()).get(`/api/v1/products?${wrong}`).expect(400);
  });

  it('never repeat or miss one between pages, although all are alike', async () => {
    const brand = randomUUID();
    const ids = [];
    for (let index = 0; index < 5; index += 1) ids.push(await add({ brand_name: brand, ...times }));
    for (const sort of ['newest', 'price_asc', 'price_desc', 'name', 'best_selling', 'rating']) {
      const found = [];
      for (const page of [1, 2, 3])
        found.push(
          ...(await read<IPage<IProductCard>>(`products?brandName=${brand}&sort=${sort}&perPage=2&page=${page}`)).items,
        );
      expect(found.map(({ id }) => id)).toEqual(ids.toReversed());
    }
  });

  it('are found by any name people know them under, the best match first', async () => {
    const figure = await add({ name: 'Ao Bing / Ngao Bính Metal Build', model_code: 'MNQ-XH03', sold: 0 });
    const kit = await add({ name: 'Ao Bing / Ngao Bính', model_code: 'MNP-XH03', sold: 9 });
    const other = await add({ name: 'Doanh Chính 100%', model_code: 'MNP-XH99' });
    for (const text of ['ngaobinh', 'Ao Bing', 'ngao bính']) expect(await listed(`q=${text}`)).toEqual([kit, figure]);
    expect(await listed('q=aobing figure')).toEqual([figure, kit]);
    expect(await listed('q=aobing&sort=newest')).toEqual([kit, figure]);
    expect(await listed('q=MNP-XH99')).toEqual([other]);
    expect(await listed(`q=${encodeURIComponent('Chính 100%')}`)).toEqual([other]);
    expect(await listed('q=%25%25')).toEqual([]);
    expect(await read('products?q=aobing&perPage=1&page=2')).toMatchObject({ total: 2, items: [{ id: figure }] });
  });

  it('offer the brands, scales and prices there are', async () => {
    const brand = randomUUID();
    await add({ brand_name: brand, scale: '1/48', price_vnd: 7 });
    await add({ brand_name: `${brand}-hidden`, scale: '1/47', is_archived: true, price_vnd: 1 });
    const filters = await read<{ brandNames: string[]; scales: string[]; minListPriceVnd: number }>('products/filters');
    expect(filters.brandNames).toContain(brand);
    expect(filters.brandNames).not.toContain(`${brand}-hidden`);
    expect(filters.scales).toEqual(['1/48', '1/60']);
    expect(filters.minListPriceVnd).toBe(7);
  });
});

describe('the page of a product', () => {
  it('opens by id, UUID and slug, with the other conditions of the same seller', async () => {
    const family = await addFamily();
    const uuid = randomUUID();
    const id = await add({ uuid, slug: 'rx-78-2-ver-ka', model_family_id: family, ownership_verified_at: now });
    const used = await add({ model_family_id: family, item_type_key: 'preowned', defects: '["Xước"]' });
    await add({ model_family_id: family, partner_id: 7 });
    await add({ model_family_id: family, is_archived: true });
    await insertRow(sequelize, 'products.product_image', { product_id: used, url: '/b.webp', sort_order: 0, ...times });
    const merged = await add({ catalog_canonical_id: id });
    for (const key of [id, uuid, uuid.toUpperCase(), 'rx-78-2-ver-ka', merged]) {
      const page = await read<IProductPageView>(`products/${key}`);
      expect(page).toMatchObject({ id, isHoldable: true });
      expect(page.products).toMatchObject([
        { id, images: [] },
        { id: used, images: ['/b.webp'], defects: ['Xước'], isHoldable: false },
      ]);
      expect(JSON.stringify(page)).not.toMatch(/importPrice|sellingPrice|ownershipReference|supplier/);
    }
  });

  it('shows the conditions of an older product without a family', async () => {
    const id = await add();
    const child = await add({ parent_product_id: id, condition: 'preowned' });
    expect((await read<IProductPageView>(`products/${id}`)).products.map((unit) => unit.id)).toEqual([id, child]);
  });

  it('is not there for what customers cannot see', async () => {
    const hidden = await add({ is_archived: true });
    for (const [key, status] of [
      [hidden, 404],
      [999_999, 404],
      ['unknown-slug', 404],
      ['a b', 400],
      ['99999999999', 400],
    ] as const)
      expect((await request(app.getHttpServer()).get(`/api/v1/products/${key}`)).status).toBe(status);
  });

  it('suggests other models in stock, one condition of each', async () => {
    const brand = randomUUID();
    const [ownFamily, otherFamily] = [await addFamily(), await addFamily()];
    const like = { brand_name: brand, scale: '1/35', category_id: kits };
    const id = await add({ ...like, model_family_id: ownFamily });
    await add({ ...like, model_family_id: ownFamily, item_type_key: 'preowned' });
    await add({ ...like, model_family_id: otherFamily, item_type_key: 'preowned' });
    const same = await add({ ...like, model_family_id: otherFamily });
    await add({ ...like, stock: 0 });
    const related = await read<IRelatedProductView[]>(`products/${id}/related`);
    expect(related).toHaveLength(4);
    expect(related[0]).toMatchObject({ product: { id: same }, reason: 'category' });
    expect(related.filter(({ product }) => product.brandName === brand)).toHaveLength(1);
  });

  it('tells buyback only the conditions with an approved price', async () => {
    const family = await addFamily();
    const approved = {
      model_family_id: family,
      pricing_reference_member_vnd: 900_000,
      target_price_approved_at: now,
      combination_key: randomUUID(),
    };
    const id = await add(approved);
    for (const wrong of [
      { target_price_approved_at: null },
      { pricing_reference_member_vnd: null },
      { service_reference_enabled: false },
      { catalog_review_required: true },
      { inventory_status: 'quarantine' },
      { partner_id: 7 },
    ])
      await add({ ...approved, combination_key: randomUUID(), ...wrong });
    expect(await read(`model-families/${family}/combinations`)).toEqual([
      { productId: id, itemType: 'new', conditionNodeIds: [], sellingPriceVnd: 900_000 },
    ]);
  });
});

describe('the products as staff see them', () => {
  it('can be narrowed and are summed up', async () => {
    const q = `staff-${randomUUID()}`;
    const family = await addFamily();
    const first = await add({ name: q, stock: 2, model_family_id: family });
    const hidden = await add({
      name: q,
      stock: 0,
      model_family_id: family,
      is_archived: true,
      listing_status: 'review',
    });
    const held = await add({ name: q, stock: 2, inventory_status: 'quarantine', is_featured: true });
    await add({ name: q, catalog_canonical_id: first });
    const of = (query: string) => read<IShelfPage>(`admin/products?q=${q}&${query}`, staff);
    const all = await of('');
    expect(all).toMatchObject({
      total: 3,
      summary: { models: 2, products: 3, stock: 4, stockLevels: [0, 2] },
    });
    expect(all.items.map(({ id }) => id)).toEqual([first, hidden, held]);
    expect(all.items[0]).toMatchObject({ importPriceVnd: 500_000, isArchived: false, salePriceVnd: 1_000_000 });
    for (const [query, ids] of [
      ['state=active', [first, held]],
      ['state=archived', [hidden]],
      ['state=review', [hidden]],
      ['state=held&state=archived', [hidden, held]],
      ['state=featured', [held]],
      ['state=unplaced', [held]],
      ['stock=2&sort=stock&direction=desc', [held, first]],
    ] as const) {
      const found = await of(query);
      expect(found.items.map(({ id }) => id)).toEqual(ids);
      expect(found.summary.products).toBe(ids.length);
    }
    expect((await of('stock=2')).summary.stockLevels).toEqual([0, 2]);
  });

  it('can be shown model by model', async () => {
    const q = `model-${randomUUID()}`;
    const family = await addFamily();
    const first = await add({ name: q, model_family_id: family });
    const partners = await add({ name: q, model_family_id: family, partner_id: 7 });
    const older = await add({ name: q });
    const last = await add({ name: q, model_family_id: family });
    const page = (number: number) =>
      read<IShelfModelPage>(`admin/products/by-model?q=${q}&perPage=2&page=${number}`, staff);
    const idsOf = ({ items }: IShelfModelPage) => items.map(({ products }) => products.map(({ id }) => id));
    expect(idsOf(await page(1))).toEqual([[last, first], [older]]);
    expect(idsOf(await page(2))).toEqual([[partners]]);
    expect(await page(3)).toMatchObject({ items: [], total: 3, summary: { models: 3, products: 4 } });
  });

  it('fit on one page of 500 for staff', async () => {
    expect(await read('admin/products?perPage=500', staff)).toMatchObject({ perPage: 500 });
    const tooMany = request(app.getHttpServer()).get('/api/v1/admin/products?perPage=501').set(staff);
    expect((await tooMany).status).toBe(400);
  });

  it('are counted with what the stock is worth', async () => {
    interface IStats {
      totals: Record<string, number>;
      brands: Record<string, unknown>[];
      conditions: { condition: string }[];
    }
    const brand = randomUUID();
    const before = await read<IStats>('admin/products/stats', staff);
    const row = { brand_name: brand, production_date: new Date(+now - 10 * 86_400_000) };
    // More than an integer holds.
    await add({ ...row, stock: 2000, price_vnd: 2_000_000, import_price_vnd: 1_500_000 });
    await add({ ...row, stock: 1, import_price_vnd: 0, pricing_reference_member_vnd: 900_000 });
    await add({ ...row, stock: 0 });
    await add({ ...row, partner_id: 7 });
    await add({ ...row, is_archived: true });
    const after = await read<IStats>('admin/products/stats', staff);
    expect(after.brands.find(({ brandName }) => brandName === brand)).toEqual({
      ...{ brandName: brand, models: 3, inStock: 2, stock: 2001 },
      ...{ costVnd: 3_000_000_000, sellingValueVnd: 4_000_900_000 },
    });
    const grown = (name: string) => after.totals[name]! - before.totals[name]!;
    expect(['products', 'outOfStock', 'withoutCost', 'listValueVnd', 'costVnd'].map(grown)).toEqual([
      3, 1, 1, 4_001_000_000, 3_000_000_000,
    ]);
    expect(after.conditions[0]).toMatchObject({ condition: 'new' });
  });

  it('are not for customers', async () => {
    for (const path of ['', '/by-model', '/stats'])
      for (const [person, status] of [
        [{}, 401],
        [customer, 403],
      ] as const)
        expect((await request(app.getHttpServer()).get(`/api/v1/admin/products${path}`).set(person)).status).toBe(
          status,
        );
  });
});
