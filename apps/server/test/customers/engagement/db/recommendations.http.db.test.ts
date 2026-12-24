import { Sequelize } from 'sequelize-typescript';
import { QueryTypes } from 'sequelize';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { addOrder } from '#test/fakes/order-rows.js';
import { addProduct } from '#test/fakes/product-rows.js';
import { signedInAs } from '#test/support/fake-actor.resolver.js';
import { startApi } from '#test/support/test-apps.js';

const customer = signedInAs({ userId: 1, role: 'USER' });
const staff = signedInAs({ userId: 3, role: 'STAFF' });
const admin = signedInAs({ userId: 9, role: 'ADMIN' });
const BROWSER = 'mu_browser_1';

let app: Awaited<ReturnType<typeof startApi>>;
let sequelize: Sequelize;
beforeAll(async () => {
  app = await startApi();
  sequelize = app.get(Sequelize);
  await sequelize.query(
    `INSERT INTO identity."user" (id, email, password_hash, first_name, last_name, created_at, updated_at)
     SELECT id, id || '@test.example', '-', 'Test', 'User', now(), now() FROM unnest(ARRAY[1, 3, 9]) id`,
  );
});
afterAll(() => app.close());
beforeEach(() =>
  sequelize.query(`TRUNCATE engagement.recommendation_event RESTART IDENTITY; DELETE FROM settings.config;
                   UPDATE products.product SET is_archived = true`),
);

type Actor = Readonly<Record<string, string>>;
interface IAnswer {
  readonly isEnabled: boolean;
  readonly items: { readonly product: { readonly id: number; readonly name: string }; readonly reason: string }[];
  readonly sections: { readonly strategy: string; readonly items: IAnswer['items'] }[];
}
const get = (path: string, actor: Actor = {}) => request(app.getHttpServer()).get(`/api/v1/${path}`).set(actor);
const list = async (query: string, actor: Actor = {}) =>
  (await get(`recommendations?${query}`, actor).expect(200)).body as IAnswer;
const tell = (event: object, actor: Actor = {}) =>
  request(app.getHttpServer())
    .post('/api/v1/recommendations/events')
    .set(actor)
    .send({ sessionKey: BROWSER, ...event });
const events = () =>
  sequelize.query<object>('SELECT * FROM engagement.recommendation_event ORDER BY id', { type: QueryTypes.SELECT });
const model = (code: string, columns: object = {}) =>
  addProduct(sequelize, { name: code, model_code: code, ...columns });

describe('what visitors do', () => {
  it('is kept by listing, with the price of the shop, and with the account when there is one', async () => {
    const listing = await model('A');
    const opened = await model('A opened', { parent_product_id: listing });
    await tell({ eventType: 'product_view', productId: opened, priceVnd: 1 }).expect(204);
    await tell({ eventType: 'add_to_cart', productId: listing }, customer).expect(204);
    await tell({ eventType: 'search', searchQuery: ' zaku ' }).expect(204);
    expect(await events()).toMatchObject([
      { event_type: 'product_view', product_id: listing, price_vnd: 1_000_000, user_id: null, session_key: BROWSER },
      { event_type: 'add_to_cart', product_id: listing, user_id: 1 },
      { event_type: 'search', product_id: null, search_query: 'zaku' },
    ]);
  });

  it('counts the same view within seconds once and forgets unknown products', async () => {
    const productId = await model('A');
    for (let time = 0; time < 2; time += 1) {
      await tell({ eventType: 'product_view', productId }).expect(204);
      await tell({ eventType: 'rec_click', productId }).expect(204);
    }
    await tell({ eventType: 'product_view', productId: 999_999 }).expect(204);
    expect(await events()).toHaveLength(3);
  });

  it('checks the form', async () => {
    for (const wrong of [
      { eventType: 'other' },
      { eventType: 'search', sessionKey: 'a b' },
      { eventType: 'dwell', dwellMs: -1 },
    ])
      await tell(wrong).expect(400);
  });
});

describe('recommendations', () => {
  it('show each model on sale once, new before pre-owned, and nothing about its cost', async () => {
    const isNew = await model('A');
    await model('A opened', { parent_product_id: isNew, condition: 'preowned', price_vnd: 600_000 });
    const onlyOpened = await model('B', { stock: 0 });
    const opened = await model('B opened', { parent_product_id: onlyOpened, condition: 'preowned' });
    await model('Sold out', { stock: 0 });

    const answer = await list('surface=home');
    expect(answer.items.map(({ product }) => product.id).sort()).toEqual([isNew, opened].sort());
    expect(JSON.stringify(answer)).not.toMatch(/import|sellingPrice/i);
  });

  it('follow what others bought in the same order, whatever condition it was', async () => {
    const [source, other, partner] = [await model('A'), await model('B'), await model('C', { brand_name: 'Other' })];
    const openedPartner = await model('C opened', { parent_product_id: partner });
    await addOrder(sequelize, [source, openedPartner]);

    const { sections } = await list(`surface=product_detail&productId=${source}`);
    const together = sections.find(({ strategy }) => strategy === 'bought_together')!.items;
    expect(together.map(({ product, reason }) => [product.id, reason])).toEqual([
      [partner, 'bought_together'],
      [other, expect.any(String)],
    ]);
  });

  it('follow what the same browser and the same account looked at, and nobody else', async () => {
    const [liked, same, other] = [
      await model('A', { brand_name: 'Kotobukiya', stock: 0 }),
      await model('B', { brand_name: 'Kotobukiya' }),
      await model('C', { sold: 50, brand_name: 'Bandai' }),
    ];
    const first = async (query: string, actor?: Actor) => (await list(query, actor)).items[0]?.product.id;
    await tell({ eventType: 'add_to_cart', productId: liked }).expect(204);
    await tell({ eventType: 'add_to_cart', productId: liked, sessionKey: 'mu_other_device' }, customer).expect(204);

    expect(await first('')).toBe(other);
    expect(await first('sessionKey=mu_somebody_else')).toBe(other);
    expect(await first(`sessionKey=${BROWSER}`)).toBe(same);
    expect(await first('', customer)).toBe(same);
  });

  it('leave out the cart and work with a product that is gone', async () => {
    const [inCart, left] = [await model('A'), await model('B')];
    const { items } = await list(
      `surface=cart&cartProductIds=${inCart},999999&cartSubtotalVnd=300000&productId=999999`,
    );
    expect(items.map(({ product }) => product.id)).toEqual([left]);
    await get('recommendations?limit=13').expect(400);
    await get('recommendations?cartProductIds=a').expect(400);
  });
});

describe('the admin', () => {
  it('is the only one who sees the report and the settings', async () => {
    for (const path of ['report', 'settings']) {
      await get(`admin/recommendations/${path}`).expect(401);
      await get(`admin/recommendations/${path}`, customer).expect(403);
      await get(`admin/recommendations/${path}`, staff).expect(403);
    }
    await request(app.getHttpServer()).put('/api/v1/admin/recommendations/settings').send({}).expect(401);
    await request(app.getHttpServer()).put('/api/v1/admin/recommendations/settings').set(staff).send({}).expect(403);
  });

  it('switches them off, starting from what the shop had before', async () => {
    await model('A');
    await sequelize.query(
      `INSERT INTO settings.config (config_key, config_value, created_at, updated_at) VALUES ('recommendation.config.v1',
       '{"enabled":true,"maxPerBrandScale":4,"surfaces":{"home":true},"freeshipThresholdVnd":500000}', now(), now())`,
    );
    const { body } = (await get('admin/recommendations/settings', admin).expect(200)) as { body: object };
    expect(body).toMatchObject({ isEnabled: true, maxPerBrandScale: 4, defaultLimit: 10 });
    const save = (settings: object) =>
      request(app.getHttpServer()).put('/api/v1/admin/recommendations/settings').set(admin).send(settings);
    await save({ ...body, maxPerBrandScale: 9 }).expect(400);
    await save({ ...body, isEnabled: false }).expect(200);

    expect((await get('admin/recommendations/settings', admin)).body).toEqual({ ...body, isEnabled: false });
    expect(await list('')).toMatchObject({ isEnabled: false, items: [], sections: [] });
    const [entry] = await sequelize.query<object>(
      `SELECT actor_user_id, action FROM audit.audit_event ORDER BY id DESC LIMIT 1`,
      { type: QueryTypes.SELECT },
    );
    expect(entry).toMatchObject({ actor_user_id: 9, action: 'engagement.saveRecommendationSettings' });
  });

  it('sees what customers did with them', async () => {
    const productId = await model('A');
    const about = { productId, strategy: 'for_you', surface: 'home' };
    await tell({ ...about, eventType: 'rec_impression' });
    await tell({ ...about, eventType: 'rec_impression', sessionKey: 'mu_other_browser' });
    await tell({ ...about, eventType: 'rec_click' });
    await tell({ ...about, eventType: 'rec_add_to_cart' });
    await tell({ eventType: 'search', searchQuery: 'Zaku' });
    await tell({ eventType: 'search', searchQuery: 'zaku' });
    await sequelize.query(
      `INSERT INTO engagement.recommendation_event (session_key, event_type, created_at, updated_at)
       VALUES ('mu_long_ago', 'rec_click', now() - interval '31 days', now())`,
    );

    const { body } = (await get('admin/recommendations/report', admin).expect(200)) as {
      body: Record<string, object[]>;
    };
    const counts = { impressions: 2, clicks: 1, addToCarts: 1, ctrPercent: 50 };
    expect(body).toMatchObject({
      days: 30,
      totals: { ...counts, addToCartPercent: 100, behaviorSignals: 2, sessions: 2 },
      topProducts: [{ productId, name: 'A', ...counts }],
      topSearches: [{ query: 'zaku', count: 2 }],
    });
    expect(body.byStrategy).toContainEqual({ strategy: 'for_you', ...counts, addToCartPercent: 100 });
    expect(body.bySurface).toContainEqual({ surface: 'home', ...counts });
  });
});
