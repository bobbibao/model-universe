import { Sequelize } from 'sequelize-typescript';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { addProduct } from '#test/fakes/product-rows.js';
import { signedInAs } from '#test/support/fake-actor.resolver.js';
import { startApi } from '#test/support/test-apps.js';

const customer = signedInAs({ userId: 1, role: 'USER' });
const staff = signedInAs({ userId: 8, role: 'STAFF' });
const admin = signedInAs({ userId: 9, role: 'ADMIN' });

let app: Awaited<ReturnType<typeof startApi>>;
let sequelize: Sequelize;
beforeAll(async () => {
  app = await startApi();
  sequelize = app.get(Sequelize);
});
afterAll(() => app.close());

const http = () => request(app.getHttpServer());
const ADMIN_URL = '/api/v1/admin/categories';
let sequence = 0;
const add = (body: object) => http().post(ADMIN_URL).set(admin).set('Idempotency-Key', `add-${sequence++}`).send(body);
const addCategory = async (name: string): Promise<{ id: number; slug: string }> => {
  const added = await add({ name });
  expect(added.status).toBe(201);
  return added.body as { id: number; slug: string };
};

describe('lists', () => {
  it('counts for customers what is neither archived nor set aside, and for staff every product', async () => {
    const kits = await addCategory('Gunpla');
    const empty = await addCategory('Bases');
    await addProduct(sequelize, { category_id: kits.id });
    await addProduct(sequelize, { category_id: kits.id, stock: 0 });
    await addProduct(sequelize, { category_id: kits.id, is_archived: true });
    await addProduct(sequelize, { category_id: kits.id, listing_status: 'review' });
    await addProduct(sequelize, { category_id: kits.id, inventory_status: 'quarantine' });
    await addProduct(sequelize);

    const shown = await http().get('/api/v1/categories').expect(200);
    expect(shown.body).toEqual([
      { id: empty.id, name: 'Bases', slug: 'bases', productCount: 0 },
      { id: kits.id, name: 'Gunpla', slug: 'gunpla', productCount: 3 },
    ]);
    const all = await http().get(ADMIN_URL).set(staff).expect(200);
    expect(all.body).toMatchObject([
      { id: kits.id, productCount: 5, createdAt: expect.any(String) as string },
      { id: empty.id, productCount: 0 },
    ]);
  });
});

describe('saving a category', () => {
  it('makes the slug from the name unless one is given', async () => {
    expect((await add({ name: ' Mô hình Đỏ ' })).body).toMatchObject({ name: 'Mô hình Đỏ', slug: 'mo-hinh-do' });
    expect((await add({ name: 'Tools', slug: 'Dụng cụ' })).body).toMatchObject({ slug: 'dung-cu' });
  });

  it.each([{}, { name: ' ' }, { name: '★' }, { name: 'A'.repeat(256) }])('refuses %j', async (body) => {
    expect((await add(body)).status).toBe(400);
  });

  it('uses a name and a slug once, whatever the case', async () => {
    await addCategory('Đồ sưu tầm');
    expect((await add({ name: 'ĐỒ SƯU TẦM', slug: 'other' })).body).toMatchObject({ reason: 'CATEGORY_NAME_TAKEN' });
    const sameSlug = await add({ name: 'Other', slug: 'do-suu-tam' });
    expect(sameSlug.status).toBe(409);
    expect(sameSlug.body).toMatchObject({ reason: 'CATEGORY_SLUG_TAKEN' });
  });

  it('adds one category when several admins add the same at once', async () => {
    const answers = await Promise.all(Array.from({ length: 8 }, () => add({ name: 'Paint' })));
    expect(answers.map(({ status }) => status).toSorted((a, b) => a - b)).toEqual([201, ...Array<number>(7).fill(409)]);
  });

  it('renames one, which may keep its own name', async () => {
    const { id } = await addCategory('Decal');
    const update = (categoryId: number, body: object) => http().put(`${ADMIN_URL}/${categoryId}`).set(admin).send(body);
    expect((await update(id, { name: 'DECAL', slug: 'decal' })).body).toMatchObject({ id, name: 'DECAL' });
    expect((await update(id, { name: 'gunpla' })).status).toBe(409);
    expect((await update(999_999, { name: 'Missing' })).status).toBe(404);
  });

  it('deletes one only while no product uses it', async () => {
    const { id } = await addCategory('Diorama');
    const remove = () => http().delete(`${ADMIN_URL}/${id}`).set(admin);
    const productId = await addProduct(sequelize, { category_id: id, is_archived: true });
    const refused = await remove();
    expect(refused.status).toBe(409);
    expect(refused.body).toMatchObject({ reason: 'CATEGORY_IN_USE' });
    await sequelize.query('UPDATE products.product SET category_id = NULL WHERE id = :productId', {
      replacements: { productId },
    });
    expect((await remove()).status).toBe(204);
    expect((await remove()).status).toBe(404);
  });
});

describe('access', () => {
  it.each([
    ['get', ADMIN_URL],
    ['post', ADMIN_URL],
    ['put', `${ADMIN_URL}/1`],
    ['delete', `${ADMIN_URL}/1`],
  ] as const)('%s %s needs staff, and an admin to change anything', async (method, url) => {
    const send = (headers: Record<string, string>) => http()[method](url).set(headers);
    expect((await send({})).status).toBe(401);
    expect((await send(customer)).status).toBe(403);
    expect((await send(staff)).status).toBe(method === 'get' ? 200 : 403);
  });
});
