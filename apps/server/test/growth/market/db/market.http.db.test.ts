import { randomUUID } from 'node:crypto';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { UNIT_OF_WORK, type IUnitOfWork } from '#common/application/unit-of-work.interface.js';
import { addDays, businessDay } from '#common/domain/business-day.js';
import { MarketFacade, marketObservationsSchema } from '#modules/growth/market/index.js';
import { addProduct } from '#test/fakes/product-rows.js';
import { signedInAs } from '#test/support/fake-actor.resolver.js';
import { insertRow } from '#test/support/insert-row.js';
import { startApi } from '#test/support/test-apps.js';

const admin = signedInAs({ userId: 9, role: 'ADMIN' });
const SKU = 'MU-RX-78';

let app: Awaited<ReturnType<typeof startApi>>;
let sequelize: Sequelize;
let productId: number;
beforeAll(async () => {
  app = await startApi();
  sequelize = app.get(Sequelize);
  productId = await addProduct(sequelize, { sku: SKU });
});
afterAll(() => app.close());

const http = () => request(app.getHttpServer());
const get = (path: string) => http().get(`/api/v1/admin/market/${path}`).set(admin);
const send = (method: 'post' | 'put', path: string, body: object = {}) =>
  http()[method](`/api/v1/admin/market/${path}`).set(admin).set('Idempotency-Key', randomUUID()).send(body);
const post = (path: string, body?: object) => send('post', path, body);
const select = <T extends object>(query: string) => sequelize.query<T>(query, { type: QueryTypes.SELECT });

interface IRow {
  readonly id: number;
}
const addCompetitor = async (name: string, website: string | null = null): Promise<IRow> => {
  const added = await post('competitors', { name, website });
  expect(added.status).toBe(201);
  return added.body as IRow;
};
const itemsOf = (body: unknown) => (body as { items: IRow[] }).items;

describe('competitors', () => {
  it('are listed by name and have it once, whatever the case', async () => {
    const orbit = await addCompetitor('Orbit Kits');
    const colony = await addCompetitor('Colony Hobby', 'https://colony.example');
    expect((await get('competitors').expect(200)).body).toEqual([
      { id: colony.id, name: 'Colony Hobby', website: 'https://colony.example', notes: null, isActive: true },
      { id: orbit.id, name: 'Orbit Kits', website: null, notes: null, isActive: true },
    ]);
    const taken = await post('competitors', { name: ' orbit kits ' });
    expect(taken.status).toBe(409);
    expect(taken.body).toMatchObject({ reason: 'COMPETITOR_NAME_TAKEN' });
    const renamed = await send('put', `competitors/${orbit.id}`, { name: 'ORBIT KITS', isActive: false });
    expect(renamed.body).toMatchObject({ name: 'ORBIT KITS', isActive: false });
    expect((await send('put', `competitors/${orbit.id}`, { name: 'Colony hobby' })).status).toBe(409);
    expect((await send('put', 'competitors/999', { name: 'Nobody' })).status).toBe(404);
  });

  it.each([{ name: 'A' }, { name: 'Fine', website: 'ftp://x.example' }, {}])('refuses %j', async (body) => {
    expect((await post('competitors', body)).status).toBe(400);
  });

  it('take their prices and campaigns with them', async () => {
    const { id } = await addCompetitor('Gone Soon');
    await post('prices', { competitorId: id, sku: SKU, priceVnd: 5_000 });
    await post('campaigns', { competitorId: id, title: 'Closing sale' });
    expect((await post(`competitors/${id}/remove`)).body).toEqual({ removed: true });
    expect((await post(`competitors/${id}/remove`)).status).toBe(404);
    expect(itemsOf((await get(`prices?competitorId=${id}`)).body)).toEqual([]);
    expect(itemsOf((await get('campaigns')).body)).toEqual([]);
  });
});

describe('prices', () => {
  it('are shown beside our product, the latest first', async () => {
    const { id: competitorId } = await addCompetitor('Builder Supply', 'https://builder.example');
    const saw = (body: object) => post('prices', { competitorId, sku: SKU, priceVnd: 900_000, ...body });
    const page = { url: 'https://www.builder.example/rx-78', isWatched: true, observedOn: '2026-10-20' };
    const older = await saw(page);
    expect(older.status).toBe(201);
    const newer = await saw({ sku: null, url: 'https://builder.example/other', observedOn: '2026-10-21' });
    const sameDay = await saw({ priceVnd: 880_000, observedOn: '2026-10-21' });

    const listed = (await get(`prices?competitorId=${competitorId}`).expect(200)).body as object;
    expect(itemsOf(listed).map(({ id }) => id)).toEqual([sameDay, newer, older].map(({ body }) => (body as IRow).id));
    expect(itemsOf(listed)[2]).toEqual({
      id: (older.body as IRow).id,
      competitor: { id: competitorId, name: 'Builder Supply' },
      ourProduct: { id: productId, sku: SKU, name: 'RX-78-2', listPriceVnd: 1_000_000 },
      url: page.url,
      isWatched: true,
      source: 'manual',
      title: null,
      priceVnd: 900_000,
      observedAt: '2026-10-20T05:00:00.000Z',
      confidence: 1,
    });
    expect(itemsOf(listed)[1]).toMatchObject({ ourProduct: null });

    const elsewhere = await saw({ url: 'https://shopee.example/1', isWatched: true });
    expect(elsewhere.status).toBe(400);
    expect(elsewhere.body).toMatchObject({ reason: 'COMPETITOR_PRICE_INVALID', details: [{ path: 'isWatched' }] });

    expect((await post(`prices/${(older.body as IRow).id}/remove`)).body).toEqual({ removed: true });
    expect((await post(`prices/${(older.body as IRow).id}/remove`)).status).toBe(404);
  });

  it('come from a file that is right in every row, or not at all', async () => {
    const { id } = await addCompetitor('File Shop');
    const header = 'competitor,sku,url,title,price_vnd,observed_at';
    const good = [`file shop,${SKU},,A kit,"1.250.000",2026-09-28`, 'File Shop,,https://f.example/2,B,990000 ₫,'];
    const wrong = await post('prices/import', {
      csv: [header, ...good, `Nobody,${SKU},,x,100000,`, 'File Shop,NO-SKU,,x,1,', 'File Shop,,,x,abc,'].join('\n'),
    });
    expect(wrong.status).toBe(400);
    expect(wrong.body).toMatchObject({
      reason: 'PRICE_FILE_INVALID',
      details: [{ path: '4.competitor' }, { path: '5.sku' }, { path: '6.price_vnd' }],
    });
    expect(itemsOf((await get(`prices?competitorId=${id}`)).body)).toEqual([]);

    expect((await post('prices/import', { csv: [header, ...good].join('\n') })).body).toEqual({ imported: 2 });
    expect(itemsOf((await get(`prices?competitorId=${id}`)).body)).toMatchObject([
      { title: 'B', source: 'csv', priceVnd: 990_000, ourProduct: null },
      { title: 'A kit', source: 'csv', priceVnd: 1_250_000, observedAt: '2026-09-28T05:00:00.000Z' },
    ]);
  });

  it('have a template', async () => {
    const template = await get('prices/template').expect(200);
    expect(template.headers['content-type']).toBe('text/csv; charset=utf-8');
    expect(template.text).toContain('competitor,sku,url,title,price_vnd,observed_at');
  });
});

describe('campaigns', () => {
  it('are kept with the days they run', async () => {
    const { id: competitorId } = await addCompetitor('Sale Shop');
    const added = await post('campaigns', {
      competitorId,
      title: 'Giảm 30% figure',
      discountPercent: 30,
      startsOn: '2026-10-01',
      endsOn: '2026-10-05',
    });
    expect(added.status).toBe(201);
    expect(added.body).toMatchObject({
      competitor: { id: competitorId, name: 'Sale Shop' },
      discountPercent: 30,
      startsAt: '2026-10-01T05:00:00.000Z',
      endsAt: '2026-10-05T05:00:00.000Z',
      source: 'manual',
    });
    const { id } = added.body as IRow;
    expect(itemsOf((await get('campaigns').expect(200)).body)).toEqual([added.body]);
    expect((await post(`campaigns/${id}/remove`)).body).toEqual({ removed: true });
    expect((await post(`campaigns/${id}/remove`)).status).toBe(404);
  });

  it.each([
    { title: 'ab' },
    { title: 'Sale', discountPercent: 101 },
    { title: 'Sale', startsOn: '2026-10-05', endsOn: '2026-10-01' },
    { title: 'Sale', competitorId: 999 },
  ])('refuses %j', async (body) => {
    expect((await post('campaigns', { competitorId: 1, ...body })).status).toBe(400);
  });
});

it('lists the seasons that are not over, the soonest first', async () => {
  const today = businessDay(new Date());
  const now = new Date();
  const add = (code: string, from: number, to: number) =>
    insertRow(sequelize, 'market.market_event', {
      code,
      name: code,
      starts_on: addDays(today, from),
      ends_on: addDays(today, to),
      created_at: now,
      updated_at: now,
    });
  await add('tet', 20, 30);
  await add('over', -5, -1);
  await add('christmas', -3, 0);
  expect((await get('events').expect(200)).body).toMatchObject([
    { code: 'christmas', startsOn: addDays(today, -3), endsOn: today, leadDays: 14, categories: [] },
    { code: 'tet' },
  ]);
});

describe('the report of a collector', () => {
  const report = (body: object) =>
    app
      .get<IUnitOfWork>(UNIT_OF_WORK)
      .run((transaction) =>
        app.get(MarketFacade).recordObservations(marketObservationsSchema.parse(body), transaction),
      );
  const observed = { observed_at: '2026-10-01T06:45:00+07:00' };

  it('keeps one point for a word and a day, the last one reported', async () => {
    const trend = { keyword: 'gunpla', date: '2026-09-30', interest: 70 };
    expect(await report({ source: 'trends', ...observed, trends: [trend, { ...trend, interest: 75 }] })).toBe(
      'trends (ok): 2 trend points, 0 prices, 0 campaigns',
    );
    await report({ source: 'trends', ...observed, trends: [{ ...trend, interest: 77 }] });
    expect(await select('SELECT keyword, geo, interest, source FROM market.market_trend_point')).toEqual([
      { keyword: 'gunpla', geo: 'VN', interest: 77, source: 'trends' },
    ]);
  });

  it('keeps the prices read on watched pages and how the run went', async () => {
    const { id } = await addCompetitor('Read Shop');
    const price = { competitor: 'read shop', sku: SKU, url: 'https://read.example/1', price_vnd: 850_000 };
    const sites = { source: 'competitor_sites', ...observed };
    await report({ ...sites, competitor_prices: [{ ...price, confidence: 0.8 }] });
    expect(itemsOf((await get(`prices?competitorId=${id}`)).body)).toMatchObject([
      { isWatched: true, source: 'scraper', priceVnd: 850_000, confidence: 0.8, ourProduct: { id: productId } },
    ]);
    const sourceOf = async () => ((await get('sources').expect(200)).body as object[])[0] as Record<string, unknown>;
    const { lastSuccessAt, ...healthy } = await sourceOf();
    expect(healthy).toMatchObject({ name: 'competitor_sites', status: 'ok', detail: null });

    await report({ ...sites, status: 'degraded', detail: '1 of 3 pages answered 429' });
    expect(await sourceOf()).toMatchObject({ status: 'degraded', detail: '1 of 3 pages answered 429', lastSuccessAt });
  });

  it('keeps the campaigns it saw', async () => {
    const { id } = await addCompetitor('Seen Shop');
    const campaign = { competitor: 'Seen Shop', title: 'Sale 11.11', discount_pct: 15, starts_at: null };
    await report({ source: 'fixture', ...observed, competitor_campaigns: [campaign] });
    expect(itemsOf((await get('campaigns')).body)).toMatchObject([
      { competitor: { id }, title: 'Sale 11.11', discountPercent: 15, startsAt: null, source: 'fixture' },
    ]);
  });

  it('is refused as a whole with everything we do not know', async () => {
    const price = { competitor: 'Nobody', sku: 'NOPE', url: 'https://x.example', price_vnd: 1 };
    const refused = report({
      source: 'trends',
      ...observed,
      trends: [{ keyword: 'refused', date: '2026-09-30', interest: 1 }],
      competitor_prices: [price],
      competitor_campaigns: [{ competitor: 'Nobody', title: 'Sale' }],
    });
    await expect(refused).rejects.toMatchObject({
      details: [
        { path: 'competitor_prices.0.competitor' },
        { path: 'competitor_prices.0.sku' },
        { path: 'competitor_campaigns.0.competitor' },
        { path: 'competitor_prices' },
      ],
    });
    expect(await select("SELECT 1 FROM market.market_trend_point WHERE keyword = 'refused'")).toEqual([]);
  });
});

it.each([
  ['get', 'competitors'],
  ['post', 'competitors'],
  ['put', 'competitors/1'],
  ['post', 'competitors/1/remove'],
  ['get', 'prices'],
  ['get', 'prices/template'],
  ['post', 'prices'],
  ['post', 'prices/import'],
  ['post', 'prices/1/remove'],
  ['get', 'campaigns'],
  ['post', 'campaigns'],
  ['post', 'campaigns/1/remove'],
  ['get', 'events'],
  ['get', 'sources'],
] as const)('%s %s is only for an admin', async (method, path) => {
  const ask = (person: Record<string, string>) => http()[method](`/api/v1/admin/market/${path}`).set(person);
  expect((await ask({})).status).toBe(401);
  expect((await ask(signedInAs({ userId: 1, role: 'USER' }))).status).toBe(403);
  expect((await ask(signedInAs({ userId: 8, role: 'STAFF' }))).status).toBe(403);
});
