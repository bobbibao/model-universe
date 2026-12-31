import { randomUUID } from 'node:crypto';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { OBJECT_STORAGE } from '#common/application/object-storage.interface.js';
import { MediaFacade } from '#modules/catalog/media/index.js';
import { InMemoryObjectStorage } from '#test/fakes/in-memory-object.storage.js';
import { addOrder } from '#test/fakes/order-rows.js';
import { png } from '#test/fakes/pictures.js';
import { addProduct } from '#test/fakes/product-rows.js';
import { signedInAs } from '#test/support/fake-actor.resolver.js';
import { startApi } from '#test/support/test-apps.js';

const customer = signedInAs({ userId: 1, role: 'USER' });
const stranger = signedInAs({ userId: 2, role: 'USER' });
const DAY_MS = 24 * 60 * 60 * 1000;

const storage = new InMemoryObjectStorage();
let app: Awaited<ReturnType<typeof startApi>>;
let sequelize: Sequelize;
beforeAll(async () => {
  app = await startApi({ override: (builder) => builder.overrideProvider(OBJECT_STORAGE).useValue(storage) });
  sequelize = app.get(Sequelize);
  await sequelize.query(
    `INSERT INTO identity."user" (id, email, password_hash, first_name, last_name, created_at, updated_at)
     SELECT id, id || '@test.example', '-', 'Cường', 'Trần', now(), now() FROM generate_series(1, 3) id`,
  );
});
afterAll(() => app.close());
beforeEach(() => sequelize.query('TRUNCATE engagement.review, outbox.messages'));

type Actor = Readonly<Record<string, string>>;
const get = (path: string, actor: Actor = {}) => request(app.getHttpServer()).get(`/api/v1/${path}`).set(actor);
const send = (path: string, actor: Actor, body: object = {}) =>
  request(app.getHttpServer()).post(`/api/v1/${path}`).set(actor).send(body);
const post = (productId: number, body: object = {}, actor: Actor = customer) =>
  send('reviews', actor, { productId, rating: 5, title: 'Đẹp', ...body });
const select = async (sql: string) => (await sequelize.query<object>(sql, { type: QueryTypes.SELECT }))[0];

const deliver = (productIds: number[], { userId = 1, daysAgo = 1 } = {}) =>
  addOrder(sequelize, productIds, {
    user_id: userId,
    status: 'DELIVERED',
    delivered_at: new Date(Date.now() - daysAgo * DAY_MS),
  });
const upload = async (actor: Actor, purpose = 'review') => {
  const started = await send('uploads', actor, { purpose, mimeType: 'image/png', sizeBytes: 100 }).expect(201);
  const { uploadId, url } = started.body as { uploadId: string; url: string };
  storage.upload(url, png(randomUUID()));
  const { body } = await send(`uploads/${uploadId}/complete`, actor, { purpose, originalName: 'a.png' }).expect(201);
  return (body as { id: number }).id;
};
const pointsOf = (userId: number) =>
  select(`SELECT coalesce(sum(balance_delta), 0)::int AS points, count(*)::int AS entries
          FROM loyalty.loyalty_ledger WHERE user_id = ${userId}`);

describe('posting a review', () => {
  it('is for signed-in customers', async () => {
    await send('reviews', {}).expect(401);
    for (const path of ['pending', 'mine', 'eligibility/1']) await get(`reviews/${path}`).expect(401);
  });

  it('saves it with the rating of the model and the points, once', async () => {
    const model = await addProduct(sequelize);
    const opened = await addProduct(sequelize, { parent_product_id: model });
    await deliver([opened]);
    await deliver([model], { userId: 2 });
    await post(model, { rating: 4 }, stranger).expect(201);
    const before = await pointsOf(1);

    const answers = await Promise.all([post(opened, { content: ' ' }), post(model), post(opened)]);

    expect(answers.map(({ status }) => status).sort()).toEqual([201, 409, 409]);
    expect(answers.find(({ status }) => status === 201)?.body).toMatchObject({ points: 5 });
    expect(before).toEqual({ points: 0, entries: 0 });
    expect(await pointsOf(1)).toEqual({ points: 5, entries: 1 });
    expect(await select(`SELECT rating, review_count FROM products.product WHERE id = ${model}`)).toEqual({
      rating: 4.5,
      review_count: 2,
    });
    expect(
      await select(`SELECT count(*)::int AS told FROM outbox.messages WHERE topic = 'engagement.ReviewPosted.v1'`),
    ).toEqual({ told: 2 });
    expect((await get(`reviews/eligibility/${model}`, customer).expect(200)).body).toEqual({
      canReview: false,
      reason: 'ALREADY_REVIEWED',
    });
  });

  it('refuses goods that were not received, or too long ago', async () => {
    const [never, onTheWay, late, foreign] = await Promise.all([1, 2, 3, 4].map(() => addProduct(sequelize)));
    await addOrder(sequelize, [onTheWay!], { user_id: 1, status: 'SHIPPED' });
    await deliver([late!], { daysAgo: 15 });
    await deliver([foreign!], { userId: 2 });

    for (const productId of [never!, onTheWay!, foreign!])
      expect((await post(productId).expect(409)).body).toMatchObject({ reason: 'NOT_RECEIVED' });
    expect((await post(late!).expect(409)).body).toMatchObject({ reason: 'WINDOW_CLOSED' });
    await post(999_999).expect(404);
    expect(await select('SELECT count(*)::int AS reviews FROM engagement.review')).toEqual({ reviews: 0 });
  });

  it('gives more points for photos, which everybody sees after they were copied', async () => {
    const productId = await addProduct(sequelize);
    await deliver([productId]);
    const fileIds = [await upload(customer), await upload(customer)];

    const { body } = await post(productId, { fileIds }).expect(201);

    expect(body).toMatchObject({ points: 15 });
    const { id } = body as { id: number };
    await app.get(MediaFacade).publish({ purpose: 'review', recordId: id });
    await app.get(MediaFacade).publish({ purpose: 'review', recordId: id });
    const { items } = (await get(`products/${productId}/reviews`).expect(200)).body as {
      items: { media: { type: string; url: string }[] }[];
    };
    expect(items[0]?.media).toHaveLength(2);
    for (const { type, url } of items[0]!.media) {
      expect(type).toBe('image');
      expect(storage.has('public', url.slice(storage.publicUrl('').length))).toBe(true);
    }
  });

  it('refuses the files of somebody else or for something else, and saves nothing', async () => {
    const productId = await addProduct(sequelize);
    await deliver([productId]);
    const before = await pointsOf(1);
    for (const fileId of [await upload(stranger), await upload(customer, 'buyback')])
      await post(productId, { fileIds: [fileId] }).expect(404);
    expect(await pointsOf(1)).toEqual(before);
    expect((await get(`reviews/eligibility/${productId}`, customer)).body).toEqual({ canReview: true, reason: null });
  });

  it('checks the form', async () => {
    const productId = await addProduct(sequelize);
    for (const wrong of [
      { rating: 0 },
      { rating: 4.5 },
      { title: ' ' },
      { title: 'a'.repeat(121) },
      { content: 'a'.repeat(2001) },
      { fileIds: [1, 2, 3, 4, 5, 6, 7] },
      { tags: Array.from({ length: 11 }, () => 'a') },
    ])
      await post(productId, wrong).expect(400);
  });
});

describe('the lists', () => {
  it('shows a customer what waits for a review and what they wrote, and nobody else', async () => {
    const model = await addProduct(sequelize, { name: 'Zaku' });
    const opened = await addProduct(sequelize, { parent_product_id: model });
    const { id: orderId } = await deliver([model, opened], { userId: 3 });
    const buyer = signedInAs({ userId: 3, role: 'USER' });

    const pending = (await get('reviews/pending', buyer).expect(200)).body as object[];
    expect(pending).toHaveLength(1);
    expect(pending[0]).toMatchObject({ productId: model, productIds: [model, opened], orderId });

    await post(model, { content: 'Khớp chắc' }, buyer).expect(201);
    expect((await get('reviews/pending', buyer).expect(200)).body).toEqual([]);
    expect((await get('reviews/mine', buyer).expect(200)).body).toMatchObject([
      { productId: model, productName: 'Zaku', content: 'Khớp chắc', points: 5, media: [] },
    ]);
    // A review from when it gave more still says what it gave.
    await sequelize.query(`
      ALTER TABLE loyalty.loyalty_ledger DISABLE TRIGGER USER;
      UPDATE loyalty.loyalty_ledger SET balance_delta = 15 WHERE user_id = 3;
      ALTER TABLE loyalty.loyalty_ledger ENABLE TRIGGER USER;
    `);
    expect((await get('reviews/mine', buyer).expect(200)).body).toMatchObject([{ points: 15 }]);
    expect((await get('reviews/mine', stranger).expect(200)).body).toEqual([]);
  });

  it('shows everybody the reviews of a product without the full name', async () => {
    const productId = await addProduct(sequelize);
    for (const [userId, rating] of [
      [1, 5],
      [2, 3],
    ] as const) {
      await deliver([productId], { userId });
      await post(productId, { rating, tags: ['Đóng gói kỹ'] }, signedInAs({ userId, role: 'USER' })).expect(201);
    }
    const { body } = await get(`products/${productId}/reviews?perPage=1`).expect(200);
    expect(body).toMatchObject({ total: 2, ratingCounts: { 1: 0, 2: 0, 3: 1, 4: 0, 5: 1 } });
    expect((body as { items: object[] }).items).toMatchObject([
      { rating: 3, author: 'Cường T.', tags: ['Đóng gói kỹ'] },
    ]);
    expect(JSON.stringify(body)).not.toContain('Trần');

    expect((await get('reviews/latest').expect(200)).body).toMatchObject([{ rating: 5, product: { id: productId } }]);
    await sequelize.query(`UPDATE products.product SET is_archived = true WHERE id = ${productId}`);
    expect((await get('reviews/latest').expect(200)).body).toEqual([]);
    await get(`products/${productId}/reviews`).expect(404);
  });
});
