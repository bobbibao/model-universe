import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { EngagementFacade } from '#modules/customers/engagement/index.js';
import { addProduct } from '#test/fakes/product-rows.js';
import { signedInAs } from '#test/support/fake-actor.resolver.js';
import { insertRow } from '#test/support/insert-row.js';
import { startApi } from '#test/support/test-apps.js';

const customer = signedInAs({ userId: 1, role: 'USER' });
const stranger = signedInAs({ userId: 2, role: 'USER' });
const staff = signedInAs({ userId: 3, role: 'STAFF' });

let app: Awaited<ReturnType<typeof startApi>>;
let sequelize: Sequelize;
beforeAll(async () => {
  app = await startApi();
  sequelize = app.get(Sequelize);
  await sequelize.query(
    `INSERT INTO identity."user" (id, email, password_hash, first_name, last_name, is_active, created_at, updated_at)
     SELECT id, id || '@test.example', '-', 'Test', 'User', id < 4, now(), now() FROM generate_series(1, 4) id`,
  );
  await sequelize.query(
    `INSERT INTO marketplace.partner_profile (id, user_id, request_key, request_digest, application, current_evidence_ids, created_at, updated_at)
     VALUES (7, 4, '-', '-', '{}', '[]', now(), now())`,
  );
});
afterAll(() => app.close());
beforeEach(() =>
  sequelize.query(
    `TRUNCATE engagement.wishlist_item, engagement.restock_subscription, engagement.contact_message, outbox.messages
     RESTART IDENTITY`,
  ),
);

type Actor = Readonly<Record<string, string>>;
type Method = 'get' | 'post' | 'put' | 'delete';
const send = (method: Method, path: string, actor: Actor = {}, body: object = {}) => {
  const call = request(app.getHttpServer())[method](`/api/v1/${path}`).set(actor);
  return method === 'get' ? call : call.send(body);
};
const events = (topic: string) =>
  sequelize.query<{ payload: object }>('SELECT payload FROM outbox.messages WHERE topic = :topic ORDER BY seq', {
    replacements: { topic },
    type: QueryTypes.SELECT,
  });
const setProduct = (id: number, changes: string) =>
  sequelize.query(`UPDATE products.product SET ${changes} WHERE id = ${id}`);

describe('wishlist', () => {
  it('is for signed-in customers', async () => {
    await send('get', 'wishlist').expect(401);
    await send('post', 'wishlist').expect(401);
    await send('delete', 'wishlist/1').expect(401);
  });

  it('keeps a product once, with the price of today, and says when it is no longer sold', async () => {
    const productId = await addProduct(sequelize, { stock: 0 });
    const added = await Promise.all([
      send('post', 'wishlist', customer, { productId }).expect(200),
      send('post', 'wishlist', customer, { productId }).expect(200),
    ]);
    expect(added[0].body).toEqual(added[1].body);
    await setProduct(productId, 'is_archived = true');
    const { body } = await send('get', 'wishlist', customer).expect(200);
    expect(body).toMatchObject([
      { productId, isAvailable: false, product: { name: 'RX-78-2', salePriceVnd: 1_000_000, stock: 0 } },
    ]);
    expect((await send('get', 'wishlist', stranger).expect(200)).body).toEqual([]);
  });

  it('says whose goods they are, as those of a partner have no member price', async () => {
    const own = await addProduct(sequelize);
    const partners = await addProduct(sequelize, { partner_id: 7 });
    for (const productId of [own, partners]) await send('post', 'wishlist', customer, { productId }).expect(200);
    const { body } = await send('get', 'wishlist', customer).expect(200);
    expect(body).toMatchObject([
      { productId: partners, product: { partnerId: 7 } },
      { productId: own, product: { partnerId: null } },
    ]);
  });

  it('refuses a product that is not sold, and an item of somebody else', async () => {
    const draft = await addProduct(sequelize, { listing_status: 'draft' });
    await send('post', 'wishlist', customer, { productId: draft }).expect(404);
    await send('post', 'wishlist', customer, { productId: 999_999 }).expect(404);
    const { body } = await send('post', 'wishlist', customer, { productId: await addProduct(sequelize) }).expect(200);
    const path = `wishlist/${(body as { id: number }).id}`;
    await send('delete', path, stranger).expect(404);
    await send('delete', path, customer).expect(204);
    await send('delete', path, customer).expect(404);
  });
});

describe('restocks', () => {
  const follow = (productId: number, isActive = true, actor: Actor = customer) =>
    send('put', `restocks/${productId}`, actor, { isActive });
  const announce = () => app.get(EngagementFacade).announceRestocks();
  const announced = () => events('engagement.ProductRestocked.v1');

  it('is for signed-in customers', async () => {
    await send('get', 'restocks').expect(401);
    await send('put', 'restocks/1').expect(401);
  });

  it('tells a customer once that the goods are back, and again only when they wait again', async () => {
    const productId = await addProduct(sequelize, { stock: 0, slug: 'zaku' });
    await Promise.all([follow(productId).expect(200), follow(productId).expect(200)]);
    await announce();
    expect(await announced()).toEqual([]);
    await setProduct(productId, 'stock = 2');
    await Promise.all([announce(), announce()]);
    await announce();
    const first = { userId: 1, productId, slug: 'zaku', stock: 2, cycle: 1 };
    expect(await announced()).toMatchObject([{ payload: first }]);
    expect((await send('get', 'restocks', customer).expect(200)).body).toMatchObject([
      { productId, isActive: false, notifiedAt: expect.any(String) as string, product: { stock: 2 } },
    ]);
    expect((await follow(productId).expect(409)).body).toMatchObject({ reason: 'RESTOCK_AVAILABLE' });
    await setProduct(productId, 'stock = 0');
    await follow(productId).expect(200);
    await setProduct(productId, 'stock = 1');
    await announce();
    expect(await announced()).toMatchObject([{ payload: first }, { payload: { cycle: 2 } }]);
  });

  it('says nothing to who stopped waiting or lost the account, nor about goods that are not sold', async () => {
    const stopped = await addProduct(sequelize, { stock: 0 });
    await follow(stopped).expect(200);
    // Somebody else stopping changes nothing here, and stopping twice is fine.
    await follow(stopped, false, stranger).expect(200);
    await follow(stopped, false).expect(200);
    await follow(stopped, false).expect(200);
    const hidden = await addProduct(sequelize, { stock: 0 });
    await follow(hidden).expect(200);
    await setProduct(hidden, "listing_status = 'draft'");
    const times = { created_at: new Date(), updated_at: new Date() };
    await insertRow(sequelize, 'engagement.restock_subscription', { user_id: 4, product_id: stopped, ...times });
    await sequelize.query('UPDATE products.product SET stock = 1');
    await announce();
    expect(await announced()).toEqual([]);
  });

  it('takes at most a hundred products and only ones on sale', async () => {
    await follow(await addProduct(sequelize, { stock: 0, is_archived: true })).expect(404);
    const [first, last] = [await addProduct(sequelize, { stock: 0 }), await addProduct(sequelize, { stock: 0 })];
    for (let count = 0; count < 99; count++) {
      const times = { created_at: new Date(), updated_at: new Date() };
      const productId = await addProduct(sequelize, { stock: 0 });
      await insertRow(sequelize, 'engagement.restock_subscription', { user_id: 1, product_id: productId, ...times });
    }
    const answers = await Promise.all([follow(first), follow(last)]);
    expect(answers.map(({ status }) => status).toSorted()).toEqual([200, 409]);
  });
});

describe('contact messages', () => {
  const contact = { name: ' Minh ', email: 'MINH@test.example', message: 'Shop còn RX-78-2 không ạ?' };

  it('reach staff once, however often the same one is sent', async () => {
    const sent = await Promise.all([send('post', 'contact', {}, contact), send('post', 'contact', {}, contact)]);
    expect(sent.map(({ status }) => status)).toEqual([204, 204]);
    expect(await events('engagement.ContactReceived.v1')).toEqual([{ payload: { messageId: 1, senderName: 'Minh' } }]);
    const { body } = await send('get', 'admin/contacts?q=rx-78&status=NEW', staff).expect(200);
    expect(body).toMatchObject({
      total: 1,
      items: [{ id: 1, name: 'Minh', email: 'minh@test.example', phone: null, status: 'NEW' }],
    });
  });

  it('are refused when the form is not complete', async () => {
    for (const wrong of [{ name: ' ' }, { email: 'minh' }, { phone: 'abc' }, { message: 'Ngắn' }])
      await send('post', 'contact', {}, { ...contact, ...wrong }).expect(400);
  });

  it('are handled by staff only', async () => {
    await send('post', 'contact', {}, { ...contact, phone: '', company: 'ABC' }).expect(204);
    for (const [method, path] of [
      ['get', 'admin/contacts'],
      ['put', 'admin/contacts/1/status'],
    ] as const) {
      await send(method, path).expect(401);
      await send(method, path, customer).expect(403);
    }
    const handled = { status: 'HANDLED' };
    await send('put', 'admin/contacts/1/status', staff, handled).expect(200);
    expect((await send('put', 'admin/contacts/1/status', staff, handled).expect(200)).body).toMatchObject(handled);
    await send('put', 'admin/contacts/99/status', staff, handled).expect(404);
    expect((await send('get', 'admin/contacts?status=NEW', staff).expect(200)).body).toMatchObject({ total: 0 });
  });
});
