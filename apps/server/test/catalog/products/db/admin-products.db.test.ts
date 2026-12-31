import { randomUUID } from 'node:crypto';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { OBJECT_STORAGE } from '#common/application/object-storage.interface.js';
import type { IProductView } from '#modules/catalog/products/application/products/queries/product.view.js';
import { InMemoryObjectStorage } from '#test/fakes/in-memory-object.storage.js';
import { addProduct } from '#test/fakes/product-rows.js';
import { signedInAs } from '#test/support/fake-actor.resolver.js';
import { insertRow } from '#test/support/insert-row.js';
import { startApi } from '#test/support/test-apps.js';

const customer = signedInAs({ userId: 1, role: 'USER' });
const staff = signedInAs({ userId: 8, role: 'STAFF' });
const admin = signedInAs({ userId: 9, role: 'ADMIN' });
const compliance = signedInAs({ userId: 9, role: 'ADMIN', scopes: ['compliance'] });
const PATH = '/api/v1/admin/products';

const storage = new InMemoryObjectStorage();
let app: Awaited<ReturnType<typeof startApi>>;
let sequelize: Sequelize;
let dentedBox: number;
beforeAll(async () => {
  app = await startApi({ override: (builder) => builder.overrideProvider(OBJECT_STORAGE).useValue(storage) });
  sequelize = app.get(Sequelize);
  await sequelize.query(
    `INSERT INTO identity."user" (id, email, password_hash, first_name, last_name, created_at, updated_at)
     SELECT id, id || '@test.example', '-', 'Test', 'User', now(), now() FROM unnest(ARRAY[1, 8, 9]) id`,
  );
  await sequelize.query(
    `INSERT INTO products.product_condition_type (key, name_vi, name_en, sku_suffix, created_at, updated_at)
     VALUES ('new', 'Mới', 'New', 'N', now(), now()), ('preowned', '2hand', 'Pre-owned', 'P', now(), now())
     ON CONFLICT DO NOTHING`,
  );
  await sequelize.query(
    `INSERT INTO marketplace.partner_profile
       (id, user_id, request_key, request_digest, application, current_evidence_ids, created_at, updated_at)
     VALUES (7, 9, '-', '-', '{}', '[]', now(), now())`,
  );
  dentedBox = await insertRow(sequelize, 'products.condition_node', {
    key: 'dented-box',
    name_vi: 'Móp hộp',
    name_en: 'Dented box',
    selectable: true,
    created_at: new Date(),
    updated_at: new Date(),
  });
});
afterAll(() => app.close());

const http = () => request(app.getHttpServer());
const post = (path: string, body: object, person = admin) =>
  http().post(`${PATH}${path}`).set(person).set('Idempotency-Key', randomUUID()).send(body);
const patch = (id: number, body: object, person = admin) => http().patch(`${PATH}/${id}`).set(person).send(body);
const get = async (id: number) => (await http().get(`${PATH}/${id}`).set(staff).expect(200)).body as IProductView;
const sheet = (changes: object = {}) => ({
  name: `Gundam ${randomUUID()}`,
  brandName: 'Bandai',
  sku: randomUUID(),
  imageUrl: '/uploads/1.webp',
  sellingPriceVnd: 900_000,
  isArchived: false,
  ...changes,
});
const add = async (changes: object = {}, person = admin): Promise<IProductView> => {
  const answer = await post('', sheet(changes), person);
  expect(answer.body).not.toHaveProperty('reason');
  expect(answer.status).toBe(201);
  return answer.body as IProductView;
};
const audited = (id: number) =>
  sequelize.query<{ action: string; details: object }>(
    `SELECT action, diff AS details FROM audit.audit_event WHERE entity_type = 'product' AND entity_id = :id ORDER BY id`,
    { replacements: { id: String(id) }, type: QueryTypes.SELECT },
  );

describe('adding a product', () => {
  it('keeps it with its prices, its place in the catalog and an address of its own', async () => {
    const name = `Tên trùng ${randomUUID()}`;
    const first = await add({ name, images: ['/uploads/2.webp', '/uploads/3.webp'], description: ' ' });
    expect(first).toMatchObject({
      name,
      description: null,
      listPriceVnd: 1_000_000,
      buybackPriceVnd: 720_000,
      stock: 0,
      sold: 0,
      isArchived: false,
      listingStatus: 'published',
      itemType: 'new',
      isIdentityLocked: false,
      images: ['/uploads/2.webp', '/uploads/3.webp'],
      source: null,
    });
    const used = await add({ name, itemType: 'preowned', conditionNodeIds: [dentedBox] });
    expect(used.slug).toMatch(new RegExp(`^${first.slug}-[0-9a-f]{6}$`));
    expect(used).toMatchObject({ modelFamilyId: first.modelFamilyId, conditionLabels: ['Móp hộp'] });
    expect(used.products.map(({ id }) => id)).toEqual([first.id, used.id]);
    expect(await audited(first.id)).toMatchObject([{ action: 'products.add' }]);
  });

  it('refuses the same combination and the same SKU, also at the same moment', async () => {
    const name = `Một mẫu ${randomUUID()}`;
    // More at once than the database pool has connections: none may need a second one while it waits.
    const answers = await Promise.all(Array.from({ length: 15 }, () => post('', sheet({ name }))));
    expect(answers.map(({ status }) => status).toSorted()).toEqual([201, ...Array.from({ length: 14 }, () => 409)]);
    expect(answers.find(({ status }) => status === 409)?.body).toMatchObject({ reason: 'COMBINATION_EXISTS' });
    const { sku } = await add();
    expect((await post('', sheet({ sku }))).body).toMatchObject({ reason: 'SKU_TAKEN' });
  });

  it('by staff waits for an admin', async () => {
    expect(await add({}, staff)).toMatchObject({ isArchived: true, listingStatus: 'review' });
  });

  it.each([
    [{ listPriceVnd: 1 }],
    [{ stock: 3 }],
    [{ buybackPriceVnd: 1 }],
    [{ partnerId: 7 }],
    [{ sellingPriceVnd: 0 }],
    [{ sellingPriceVnd: 1_000_000_001 }],
    [{ imageUrl: 'javascript:alert(1)' }],
    [{ images: Array.from({ length: 11 }, () => '/uploads/1.webp') }],
    [{ categoryId: 999_999 }],
    [{ supplierId: 999_999 }],
    [{ modelFamilyId: 999_999 }],
    [{ conditionNodeIds: [999_999] }],
    [{ conditionPercent: 101 }],
    [{ itemType: 'preowned', imageUrl: 'https://elsewhere.example/1.jpg' }],
  ])('refuses %j', async (wrong) => {
    expect((await post('', sheet(wrong))).status).toBe(400);
  });
});

describe('another condition of a model', () => {
  const condition = { itemType: 'preowned', sellingPriceVnd: 450_000 };

  it('is a hidden product with the identity of the model and its own price', async () => {
    const base = await add({ scale: '1/100', images: ['/uploads/2.webp'] });
    const first = (await post(`/${base.id}/conditions`, condition)).body as IProductView;
    expect(first).toMatchObject({
      name: base.name,
      scale: '1/100',
      sku: `${base.sku}-P1`,
      imageUrl: base.imageUrl,
      images: base.images,
      sellingPriceVnd: 450_000,
      isArchived: true,
      modelFamilyId: base.modelFamilyId,
    });
    const second = await post(`/${base.id}/conditions`, { ...condition, conditionNodeIds: [dentedBox] }, staff);
    expect(second.body).toMatchObject({ sku: `${base.sku}-P2`, listingStatus: 'review' });
    expect((await post(`/${base.id}/conditions`, condition)).body).toMatchObject({ reason: 'COMBINATION_EXISTS' });
  });

  it('gives an older product its place first, and is refused for the goods of a partner', async () => {
    const old = await addProduct(sequelize, { name: `Cũ ${randomUUID()}`, catalog_review_required: true });
    const { modelFamilyId } = (await post(`/${old}/conditions`, condition)).body as IProductView;
    expect(await get(old)).toMatchObject({ modelFamilyId, needsReview: false, stock: 5, importPriceVnd: 500_000 });
    const partners = await addProduct(sequelize, { partner_id: 7 });
    expect((await post(`/${partners}/conditions`, condition)).body).toMatchObject({
      reason: 'PARTNER_LISTING_REQUIRED',
    });
    expect((await post('/999999/conditions', condition)).status).toBe(404);
  });
});

describe('editing a product', () => {
  it('changes the model for all its conditions and never the stock', async () => {
    const base = await add();
    const { id } = (await post(`/${base.id}/conditions`, { itemType: 'preowned', sellingPriceVnd: 450_000 }))
      .body as IProductView;
    await sequelize.query('UPDATE products.product SET stock = 4, import_price_vnd = 123 WHERE id = :id', {
      replacements: { id: base.id },
    });
    const name = `Tên mới ${randomUUID()}`;
    const edited = await patch(base.id, { name, images: ['/uploads/9.webp'] });
    expect(edited.body).toMatchObject({ name, stock: 4, importPriceVnd: 123, images: ['/uploads/9.webp'] });
    expect((edited.body as IProductView).slug).toBe(base.slug);
    expect(await get(id)).toMatchObject({ name, sellingPriceVnd: 450_000 });
    const [entry] = (await audited(base.id)).slice(-1);
    expect(entry).toMatchObject({ action: 'products.edit', details: { fields: ['name', 'images'] } });
  });

  it('sorts a model as a Metal Build with all its conditions', async () => {
    const base = await add({ modelKind: 'kit' });
    const { id } = (await post(`/${base.id}/conditions`, { itemType: 'preowned', sellingPriceVnd: 450_000 }))
      .body as IProductView;
    expect(await get(id)).toMatchObject({ modelKind: 'kit', assemblyState: 'unassembled' });
    expect((await patch(base.id, { modelKind: 'metal_build' })).status).toBe(200);
    for (const productId of [base.id, id])
      expect(await get(productId)).toMatchObject({ modelKind: 'metal_build', assemblyState: 'assembled' });
    expect((await patch(base.id, { modelKind: 'figure' })).status).toBe(400);
  });

  it('takes a new price only with the list price that was seen', async () => {
    const { id } = await add();
    const price = { sellingPriceVnd: 1_800_000 };
    expect((await patch(id, price)).body).toMatchObject({ reason: 'PRICE_CHANGED' });
    expect((await patch(id, { ...price, expectedListPriceVnd: 1_000_000 })).body).toMatchObject({
      listPriceVnd: 2_000_000,
    });
    expect((await patch(id, { listPriceVnd: 5 })).status).toBe(400);
  });

  it('keeps what a product is once something was recorded about it', async () => {
    const { id } = await add();
    await insertRow(sequelize, 'products.catalog_intake', {
      product_id: id,
      source_type: 'buyback',
      source_id: randomUUID(),
      quantity: 1,
      unit_cost_vnd: 1,
      created_at: new Date(),
      updated_at: new Date(),
    });
    expect((await patch(id, { itemType: 'preowned' })).body).toMatchObject({ reason: 'SKU_IDENTITY_LOCKED' });
    expect(await get(id)).toMatchObject({ itemType: 'new', isIdentityLocked: true });
    const { id: unused } = await add();
    expect((await patch(unused, { itemType: 'preowned' })).body).toMatchObject({ itemType: 'preowned' });
  });

  it('is limited for staff', async () => {
    const onSale = await add();
    expect((await patch(onSale.id, { name: 'x' }, staff)).status).toBe(403);
    const { id } = await add({}, staff);
    expect((await patch(id, { isArchived: false }, staff)).status).toBe(403);
    expect((await patch(id, { scale: '1/60' }, staff)).body).toMatchObject({ scale: '1/60', listingStatus: 'review' });
    expect((await patch(id, { isArchived: false })).body).toMatchObject({ listingStatus: 'published' });
  });
});

describe('a pawned unit', () => {
  const pawn = async (productId: number, status: string, governance: object) => {
    await sequelize.query('DELETE FROM trade_in.pawn_contract WHERE product_id = :productId', {
      replacements: { productId },
    });
    await insertRow(sequelize, 'trade_in.pawn_contract', {
      user_id: 1,
      request_key: randomUUID(),
      request_digest: '-',
      asset: '{}',
      product_id: productId,
      status,
      governance: JSON.stringify(governance),
      created_at: new Date(),
      updated_at: new Date(),
    });
  };
  const titleTransfer = { reference: 'HD-1' };

  it('goes on sale only after the shop owns it beyond dispute', async () => {
    const { id } = await add({ isArchived: true });
    for (const [status, governance] of [
      ['active', {}],
      ['disposed', {}],
      ['disposed', { titleTransfer: null }],
      ['disposed', { titleTransfer, disputed: true }],
    ] as const) {
      await pawn(id, status, governance);
      expect((await patch(id, { isArchived: false })).body).toMatchObject({ reason: 'OWNERSHIP_UNSETTLED' });
      const proof = { ownershipVerified: true, reference: 'Biên bản 01' };
      expect((await post(`/${id}/ownership`, proof, compliance)).status).toBe(409);
    }
    await pawn(id, 'disposed', { titleTransfer });
    expect((await patch(id, { isArchived: false })).body).toMatchObject({ isArchived: false });
  });
});

describe('ownership', () => {
  it('is verified with a proof by compliance only', async () => {
    const { id } = await add();
    const proof = { ownershipVerified: true, reference: 'Hoá đơn 2026-01' };
    expect((await post(`/${id}/ownership`, proof)).status).toBe(403);
    expect((await post(`/${id}/ownership`, { ...proof, reference: 'x' }, compliance)).status).toBe(400);
    const { body } = await post(`/${id}/ownership`, proof, compliance);
    expect(body).toMatchObject({ ownershipReference: proof.reference, ownershipVerifiedAt: expect.any(String) });
  });
});

describe('changing many products', () => {
  const itemsOf = (...products: { readonly id: number; readonly updatedAt: unknown }[]) =>
    products.map(({ id, updatedAt }) => ({ productId: id, expectedUpdatedAt: updatedAt }));

  it('changes only what differs and records each', async () => {
    const products = [await add(), await add({ isFeatured: true })];
    const answer = await post('/bulk', { items: itemsOf(...products), changes: { isFeatured: true } });
    expect(answer.body).toEqual({ selectedCount: 2, updatedCount: 1 });
    expect((await get(products[0]!.id)).isFeatured).toBe(true);
    expect((await audited(products[0]!.id)).at(-1)).toMatchObject({ details: { fields: ['isFeatured'] } });
  });

  it('changes conditions of single products and keeps prices and stock', async () => {
    const product = await add();
    const changes = { itemType: 'preowned', conditionNodeIds: [dentedBox] };
    expect((await post('/bulk', { items: itemsOf(product), changes })).status).toBe(200);
    expect(await get(product.id)).toMatchObject({ ...changes, sellingPriceVnd: 900_000, stock: 0 });
  });

  it('changes nothing when one product does not qualify, and names each with its reason', async () => {
    const good = await add();
    const stale = { ...(await add()), updatedAt: '2020-01-01T00:00:00.000Z' };
    const withoutPhoto = await add({ imageUrl: 'https://elsewhere.example/1.jpg' });
    const hidden = await add({ isArchived: true });
    for (const [wrong, changes, reason] of [
      [stale, { isFeatured: true }, 'PRODUCT_CHANGED'],
      [hidden, { isFeatured: true }, 'NOT_ON_SALE'],
      [withoutPhoto, { itemType: 'preowned' }, 'REAL_PHOTO_REQUIRED'],
    ] as const) {
      const { body } = await post('/bulk', { items: itemsOf(good, wrong), changes });
      expect(body).toMatchObject({ reason: 'BULK_PRODUCT_BLOCKED', details: [{ path: 'items.1', reason }] });
    }
    const gone = { ...good, id: 999_999 };
    const answer = await post('/bulk', { items: itemsOf(good, gone), changes: { isFeatured: true } });
    expect(answer.body).toMatchObject({ reason: 'BULK_PRODUCT_CHANGED' });
    expect(await get(good.id)).toMatchObject({ isFeatured: false, itemType: 'new' });
  });

  it('takes products off sale and puts them back, once for each request', async () => {
    const products = [await add({ isFeatured: true }), await add()];
    const off = { items: itemsOf(...products), changes: { isArchived: true } };
    const key = randomUUID();
    const send = () => http().post(`${PATH}/bulk`).set(admin).set('Idempotency-Key', key).send(off);
    expect((await send()).body).toEqual({ selectedCount: 2, updatedCount: 2 });
    expect((await send()).body).toEqual({ selectedCount: 2, updatedCount: 2 });
    const hidden = await Promise.all(products.map(({ id }) => get(id)));
    for (const product of hidden) expect(product).toMatchObject({ isArchived: true, isFeatured: false });
    expect((await audited(products[0]!.id)).at(-1)).toMatchObject({ details: { isArchived: true } });

    const back = { isArchived: false, inventoryStatus: 'available', isServiceReference: false };
    expect((await post('/bulk', { items: itemsOf(...hidden), changes: back })).status).toBe(200);
    expect(await get(products[1]!.id)).toMatchObject({ ...back, listingStatus: 'published' });
  });

  it('refuses goods that may not go on sale together with all the others', async () => {
    const good = await add({ isArchived: true });
    const merged = await add({ isArchived: true });
    await sequelize.query('UPDATE products.product SET catalog_canonical_id = :good WHERE id = :merged', {
      replacements: { good: good.id, merged: merged.id },
    });
    const pawned = await add({ isArchived: true });
    await insertRow(sequelize, 'trade_in.pawn_contract', {
      user_id: 1,
      request_key: randomUUID(),
      request_digest: '-',
      asset: '{}',
      product_id: pawned.id,
      status: 'active',
      governance: '{}',
      created_at: new Date(),
      updated_at: new Date(),
    });
    const { body } = await post('/bulk', { items: itemsOf(good, merged, pawned), changes: { isArchived: false } });
    expect(body).toMatchObject({
      details: [
        { path: 'items.1', reason: 'PRODUCT_MERGED' },
        { path: 'items.2', reason: 'OWNERSHIP_UNSETTLED' },
      ],
    });
    expect((await get(good.id)).isArchived).toBe(true);
  });

  it('takes 500 products, and no more', async () => {
    const itemsUpTo = (count: number) =>
      Array.from({ length: count }, (_, index) => ({
        productId: 1_000_000 + index,
        expectedUpdatedAt: new Date().toISOString(),
      }));
    const changes = { isArchived: true };
    expect((await post('/bulk', { items: itemsUpTo(500), changes })).body).toMatchObject({
      reason: 'BULK_PRODUCT_CHANGED',
    });
    expect((await post('/bulk', { items: itemsUpTo(501), changes })).status).toBe(400);
    const both = { isArchived: true, isFeatured: true };
    expect((await post('/bulk', { items: itemsOf(await add()), changes: both })).status).toBe(400);
  });
});

describe('the rest', () => {
  it('archives and never deletes', async () => {
    const { id } = await add({ isFeatured: true });
    for (let time = 0; time < 2; time += 1) expect((await http().delete(`${PATH}/${id}`).set(admin)).status).toBe(204);
    expect(await get(id)).toMatchObject({ isArchived: true, isFeatured: false });
    expect(await audited(id)).toHaveLength(2);
    const partners = await addProduct(sequelize, { partner_id: 7 });
    expect((await http().delete(`${PATH}/${partners}`).set(admin)).status).toBe(409);
  });

  it('stores uploaded pictures, all or none', async () => {
    const png = Buffer.from('89504e470d0a1a0a0000', 'hex');
    const upload = (...files: Buffer[]) =>
      files.reduce(
        (call, file, index) => call.attach('files', file, `${index}.png`),
        http().post(`${PATH}/pictures`).set(staff),
      );
    const { body } = await upload(png, png);
    expect(body).toHaveLength(2);
    const [imageUrl] = body as string[];
    expect(await add({ itemType: 'preowned', imageUrl })).toMatchObject({ imageUrl, isArchived: false });
    const before = storage.objects.size;
    expect((await upload(png, Buffer.from('text'))).status).toBe(400);
    expect(storage.objects.size).toBe(before);
  });

  it('is for the people it is meant for', async () => {
    const { id } = await add();
    const bulk = { items: [{ productId: id, expectedUpdatedAt: new Date() }], changes: { isFeatured: true } };
    expect((await post('/bulk', bulk, staff)).status).toBe(403);
    expect((await http().delete(`${PATH}/${id}`).set(staff)).status).toBe(403);
    for (const [person, status] of [
      [{}, 401],
      [customer, 403],
    ] as const) {
      expect((await http().get(`${PATH}/${id}`).set(person)).status).toBe(status);
      expect((await post('', sheet(), person)).status).toBe(status);
      expect((await patch(id, {}, person)).status).toBe(status);
      expect((await http().post(`${PATH}/pictures`).set(person)).status).toBe(status);
    }
  });
});
