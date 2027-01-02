import { randomUUID } from 'node:crypto';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { OBJECT_STORAGE } from '#common/application/object-storage.interface.js';
import type { ListedPartCategoryDto, PartCategoryDto } from '#modules/catalog/parts/dto/part-category.dto.js';
import type { PartConditionDto } from '#modules/catalog/parts/dto/part-condition.dto.js';
import type { PartHistoryDto, PartPageDto } from '#modules/catalog/parts/dto/part-list.dto.js';
import type { PartModelPageDto, ShopModelsDto } from '#modules/catalog/parts/dto/part-model.dto.js';
import type { MovementPageDto } from '#modules/catalog/parts/dto/part-stock.dto.js';
import type { PartDto } from '#modules/catalog/parts/dto/part.dto.js';
import { InMemoryObjectStorage } from '#test/fakes/in-memory-object.storage.js';
import { png } from '#test/fakes/pictures.js';
import { addProduct } from '#test/fakes/product-rows.js';
import { startApi } from '#test/support/test-apps.js';
import { accountant, admin, collaborator, customer, keeper, PartsTestbed, seller } from '../parts-testbed.js';

const DAY_MS = 86_400_000;
const fromNow = (days: number): string => new Date(Date.now() + days * DAY_MS).toISOString();

let app: Awaited<ReturnType<typeof startApi>>;
let bed: PartsTestbed;
beforeAll(async () => {
  const storage = new InMemoryObjectStorage();
  app = await startApi({ override: (builder) => builder.overrideProvider(OBJECT_STORAGE).useValue(storage) });
  bed = await new PartsTestbed(app).prepare();
});
afterAll(() => app.close());

describe('access', () => {
  it('is for staff, and what changes the shop for admins', async () => {
    const { id } = await bed.add();
    const routes = [
      ...['/parts', '/part-categories', '/part-models', '/part-models/of-shop', '/part-conditions'],
      ...[`/parts/${id}`, '/part-stock/movements'],
    ].map((path) => ['get', `admin${path}`] as const);
    for (const [method, path] of routes) {
      await bed.send(method, path, null, undefined, 401);
      await bed.send(method, path, customer, undefined, 403);
      await bed.send(method, path, collaborator);
    }
    const forAdmins = [
      ['get', `admin/parts/${id}/history`],
      ['post', 'admin/part-categories'],
      ['put', 'admin/part-categories/order'],
      ['put', `admin/part-categories/${bed.category('KH')}`],
      ['delete', `admin/part-categories/${bed.category('KH')}`],
      ['put', 'admin/part-models/1'],
      ['post', 'admin/part-conditions'],
      ['put', 'admin/part-conditions/1'],
    ] as const;
    for (const [method, path] of forAdmins) {
      await bed.send(method, path, null, {}, 401);
      for (const actor of [customer, seller, collaborator, accountant]) await bed.send(method, path, actor, {}, 403);
    }
    const stock = [
      ['receipts', [customer, seller, collaborator]],
      ['issues', [customer, seller, collaborator]],
      ['count', [customer, seller, collaborator, keeper]],
    ] as const;
    for (const [path, refused] of stock) {
      await bed.send('post', `admin/part-stock/${id}/${path}`, null, {}, 401);
      for (const actor of refused) await bed.send('post', `admin/part-stock/${id}/${path}`, actor, {}, 403);
    }
    for (const [method, path] of [
      ['post', 'admin/parts'],
      ['post', 'admin/parts/pictures'],
      ['post', 'admin/part-models'],
      ['put', `admin/parts/${id}`],
    ] as const) {
      await bed.send(method, path, null, {}, 401);
      await bed.send(method, path, customer, {}, 403);
    }
  });

  it('shows costs only to those the owner lets see them, and profits to admins', async () => {
    const { id, sku } = await bed.add();
    expect(await bed.get(id)).toMatchObject({ costVnd: 60_000, profit: { grossProfitVnd: 90_000, marginBps: 6000 } });
    expect(await bed.get(id, accountant)).toMatchObject({ costVnd: 60_000, profit: null });
    expect(await bed.get(id, keeper)).toMatchObject({ costVnd: null, profit: null });
    const listed = async (actor: typeof admin) =>
      (await bed.send<PartPageDto>('get', `admin/parts?q=${sku}`, actor)).items.map(({ costVnd }) => costVnd);
    expect([await listed(admin), await listed(accountant), await listed(seller)]).toEqual([[60_000], [60_000], [null]]);
    const moved = async (actor: typeof admin) =>
      (await bed.send<MovementPageDto>('get', `admin/part-stock/movements?partId=${id}`, actor)).items;
    expect((await moved(accountant))[0]).toMatchObject({ unitCostVnd: 60_000 });
    expect((await moved(keeper))[0]).toMatchObject({ unitCostVnd: null, quantityChange: 5 });
  });
});

describe('the categories', () => {
  const category = (change: object = {}) => ({ parentId: null, code: 'NEW', name: 'Mới', ...change });
  const list = () => bed.send<ListedPartCategoryDto[]>('get', 'admin/part-categories', admin);

  it('start with the groups of the owner, the parents before what is below them', async () => {
    const categories = await list();
    expect(categories.filter(({ parentId }) => parentId === null).slice(0, 3)).toMatchObject([
      { code: 'VK', name: 'Vũ khí mô hình', slug: 'vu-khi-mo-hinh' },
      { code: 'AC', name: 'Áo choàng' },
      { code: 'BD', name: 'Body' },
    ]);
    expect(new Set(categories.map(({ slug }) => slug)).size).toBe(categories.length);
    expect(categories[1]).toMatchObject({ code: 'VK-KIEM', parentId: categories[0]!.id });
  });

  it('are added, renamed, moved, sorted and hidden', async () => {
    const top = await bed.send<PartCategoryDto>('post', 'admin/part-categories', admin, category({ code: 'abc' }));
    expect(top).toMatchObject({ code: 'ABC', slug: 'moi', isActive: true, parentId: null });
    const below = (code: string) =>
      bed.send<PartCategoryDto>(
        'post',
        'admin/part-categories',
        admin,
        category({ parentId: top.id, code, name: `Nhóm ${code}` }),
      );
    const [first, second] = [await below('ABC-1'), await below('ABC-2')];
    expect([first.sortOrder, second.sortOrder]).toEqual([0, 1]);

    const order = { parentId: top.id, categoryIds: [second.id, first.id] };
    await bed.send('put', 'admin/part-categories/order', admin, order, 204);
    const idsBelow = async () => (await list()).filter(({ parentId }) => parentId === top.id).map(({ id }) => id);
    expect(await idsBelow()).toEqual([second.id, first.id]);
    const partly = { ...order, categoryIds: [second.id] };
    await bed.send('put', 'admin/part-categories/order', admin, partly, 409);

    const change = category({ parentId: first.id, code: 'ABC-2', name: 'Chuyển', isActive: false });
    expect(await bed.send('put', `admin/part-categories/${second.id}`, admin, change)).toMatchObject({
      ...{ parentId: first.id, name: 'Chuyển', slug: second.slug, isActive: false },
    });
    const loop = category({ parentId: second.id, code: 'ABC-1', name: 'Nhóm ABC-1' });
    expect(await bed.send('put', `admin/part-categories/${first.id}`, admin, loop, 409)).toMatchObject({
      reason: 'CATEGORY_LOOP',
    });
  });

  it('refuse a code or a name twice, and a long code at the top', async () => {
    const refuse = (change: object, status: number) =>
      bed.send('post', 'admin/part-categories', admin, category(change), status);
    expect(await refuse({ code: 'vk' }, 409)).toMatchObject({ reason: 'CATEGORY_CODE_TAKEN' });
    expect(await refuse({ code: 'XX', name: 'áo choàng' }, 409)).toMatchObject({ reason: 'CATEGORY_NAME_TAKEN' });
    expect(await refuse({ code: 'LONG-CODE' }, 400)).toMatchObject({ reason: 'CATEGORY_CODE_INVALID' });
    expect(await refuse({ code: 'YY', parentId: 999_999 }, 400)).toMatchObject({ reason: 'CATEGORY_UNKNOWN' });
    await refuse({ code: 'có dấu' }, 400);
  });

  it('are deleted only while nothing uses them; hiding one keeps its parts', async () => {
    const [used, empty] = await Promise.all(
      ['Q1', 'Q2'].map((code) =>
        bed.send<PartCategoryDto>('post', 'admin/part-categories', admin, category({ code, name: code })),
      ),
    );
    const { id } = await bed.add({ extraCategoryIds: [used!.id] });
    for (const inUse of [used!.id, bed.category('VK')])
      expect(await bed.send('delete', `admin/part-categories/${inUse}`, admin, undefined, 409)).toMatchObject({
        reason: 'PART_CATEGORY_IN_USE',
      });
    await bed.send('delete', `admin/part-categories/${empty!.id}`, admin, undefined, 204);
    const hidden = category({ code: 'Q1', name: 'Q1', isActive: false });
    await bed.send('put', `admin/part-categories/${used!.id}`, admin, hidden);
    expect(await bed.get(id)).toMatchObject({ extraCategoryIds: [used!.id], shownStatus: 'selling' });
    expect((await list()).find((listed) => listed.id === used!.id)).toMatchObject({ partCount: 1 });
  });
});

describe('the compatible models', () => {
  const find = async (q: string) =>
    (
      await bed.send<PartModelPageDto>('get', `admin/part-models?q=${encodeURIComponent(q)}&perPage=100`, admin)
    ).items.map(({ code }) => code);

  it('are found by any of their names, with or without marks, and entered once', async () => {
    const zhaoYun = { code: 'TV-01', name: 'Triệu Vân', nameEn: 'Zhao Yun', nameZh: '赵云', aliases: ['Tử Long'] };
    const model = await bed.addModel(zhaoYun, collaborator);
    for (const q of ['trieu van', 'Triệu', 'ZHAO', '赵云', 'tu long', 'tv-01', 'bandai van'])
      expect(await find(q)).toContain('TV-01');
    expect(await find('trieu 999')).toEqual([]);
    const again = (change: object) =>
      bed.send('post', 'admin/part-models', admin, { ...zhaoYun, brandName: 'Bandai', ...change }, 409);
    expect(await again({ code: 'tv-01', name: 'Khác' })).toMatchObject({ reason: 'PART_MODEL_CODE_TAKEN' });
    expect(await again({ code: 'TV-02', name: 'triệu vân' })).toMatchObject({ reason: 'PART_MODEL_EXISTS' });

    const { id } = await bed.add({ compatibility: [{ modelId: model.id, status: 'confirmed' }] });
    const hidden = { ...zhaoYun, brandName: 'Bandai', isActive: false };
    await bed.send('put', `admin/part-models/${model.id}`, admin, hidden);
    expect(await bed.get(id)).toMatchObject({ compatibility: [{ modelId: model.id, name: 'Triệu Vân' }] });
    expect(
      (await bed.send<PartModelPageDto>('get', 'admin/part-models?isActive=false&q=tv-01', admin)).items,
    ).toMatchObject([{ partCount: 1, isActive: false }]);
  });
});

describe("the models of the shop's own products", () => {
  const ofShop = (query: Readonly<Record<string, string>>, actor = admin) =>
    bed.send<ShopModelsDto>('get', `admin/part-models/of-shop?${new URLSearchParams(query).toString()}`, actor);

  it('are suggested once each, sold out and hidden ones too, never those of partners or other parts', async () => {
    const sequelize = app.get(Sequelize);
    const model = { brand_name: 'Hãng Gốm', scale: '1/72', image_url: '/uploads/gom.webp' };
    await addProduct(sequelize, { ...model, name: 'Gốm Tướng Quân', model_code: 'GTQ-1', condition: 'preowned' });
    await addProduct(sequelize, { ...model, name: 'Gốm Tướng Quân', model_code: 'GTQ-1', stock: 0 });
    await addProduct(sequelize, { ...model, name: 'Gốm Thích Khách', sku: 'GTK-SKU', is_archived: true });
    await bed.add({ name: 'Mũ Gốm Tướng Quân' });

    const general = { code: 'GTQ-1', name: 'Gốm Tướng Quân', brandName: 'Hãng Gốm', scale: '1/72' };
    const shown = { ...general, imageUrl: '/uploads/gom.webp' };
    expect(await ofShop({ q: 'gom tuong' }, collaborator)).toEqual([{ modelId: null, ...shown }]);
    expect((await ofShop({ q: 'gom' })).map(({ code }) => code).toSorted()).toEqual(['GTK-SKU', 'GTQ-1']);
    expect(await ofShop({ partName: 'vải đỏ gốm tướng quân' })).toEqual([{ modelId: null, ...shown }]);
    expect([await ofShop({}), await ofShop({ partName: 'Kiếm' })]).toEqual([[], []]);

    // Chosen once, it is a compatible model; hidden there, nobody is led to it again.
    const added = await bed.addModel(shown, collaborator);
    expect(await ofShop({ q: 'GTQ' })).toEqual([{ modelId: added.id, ...shown }]);
    await bed.send('put', `admin/part-models/${added.id}`, admin, { ...shown, isActive: false });
    expect(await ofShop({ q: 'GTQ' })).toEqual([]);
  });
});

it('adds a condition and hides it', async () => {
  const condition = { name: 'Hàng trưng bày', isNew: false, requiresDefect: false };
  const added = await bed.send<PartConditionDto>('post', 'admin/part-conditions', admin, condition);
  expect(added).toMatchObject({ key: 'hang_trung_bay', isActive: true });
  await bed.send('post', 'admin/part-conditions', admin, condition, 409);
  const hidden = { ...condition, isActive: false };
  expect(await bed.send('put', `admin/part-conditions/${added.id}`, admin, hidden)).toMatchObject({ isActive: false });
  await bed.send('put', 'admin/part-conditions/999999', admin, { ...hidden, name: 'Khác' }, 404);
});

describe('adding a part', () => {
  it('gives it the next SKU of its group and receives what is on the shelf', async () => {
    const [first, second] = [
      await bed.add({ categoryId: bed.category('CA-TRAI') }),
      await bed.add({ categoryId: bed.category('CA') }),
    ];
    expect([first.sku, second.sku]).toEqual(['UM-DL-CA-0001', 'UM-DL-CA-0002']);
    expect(first).toMatchObject({
      ...{ version: 1, status: 'selling', shownStatus: 'selling', source: 'whole_kit', isSkuFixed: true },
      ...{ stock: { available: 5, held: 0, physical: 5 }, costVnd: 60_000, salePriceVnd: 150_000 },
      ...{ createdByName: 'Lê Bảo', sale: null, compatibility: [] },
    });
    const { items } = await bed.send<MovementPageDto>('get', `admin/part-stock/movements?partId=${first.id}`, admin);
    expect(items).toMatchObject([
      {
        cause: 'stock_import',
        quantityChange: 5,
        stockBefore: 0,
        stockAfter: 5,
        source: 'whole_kit',
        actorName: 'Lê Bảo',
      },
    ]);
  });

  it('never gives one SKU twice, also to many people at once', async () => {
    const parts = await Promise.all(
      Array.from({ length: 8 }, () => bed.add({ categoryId: bed.category('BS'), stock: null })),
    );
    expect(parts.map(({ sku }) => sku).toSorted()).toEqual(
      Array.from({ length: 8 }, (_, index) => `UM-DL-BS-000${index + 1}`),
    );
    await bed.add({ sku: 'um-dl-gi-0001' });
    expect(await bed.add({ categoryId: bed.category('GI') })).toMatchObject({ sku: 'UM-DL-GI-0002' });
    expect(await bed.send('post', 'admin/parts', admin, bed.sheet({ sku: 'UM-DL-GI-0001' }), 409)).toMatchObject({
      reason: 'SKU_TAKEN',
    });
  });

  it('is done once for the same request', async () => {
    const key = randomUUID();
    const send = () => bed.request('post', 'admin/parts', admin, bed.sheet({ name: 'Một lần' }), key);
    const [first, again] = [await send(), await send()];
    expect((again.body as PartDto).id).toBe((first.body as PartDto).id);
    expect((await bed.send<PartPageDto>('get', 'admin/parts?q=mot+lan', admin)).total).toBe(1);
  });

  it('is a draft without a price when staff do it', async () => {
    const draft = { status: 'draft', listPriceVnd: 0, stock: null, imageUrl: '' };
    const part = await bed.add(draft, collaborator);
    expect(part).toMatchObject({ status: 'draft', listPriceVnd: 0, sku: expect.stringMatching(/^UM-DL-VK-\d{4}$/) });
    const refuse = (change: object, actor = collaborator) =>
      bed.send('post', 'admin/parts', actor, bed.sheet({ ...draft, ...change }), 403);
    for (const change of [
      { listPriceVnd: 1000 },
      { status: 'selling' },
      { sku: 'MY-SKU' },
      { warehouseLocation: 'A1' },
    ])
      expect(await refuse(change)).toMatchObject({ reason: 'PART_FIELD_RESERVED' });
    expect(await refuse({ stock: { quantity: 1 } })).toMatchObject({ reason: 'PART_STOCK_RESERVED' });
    await bed.add({ ...draft, warehouseLocation: 'A1', stock: { quantity: 1, unitCostVnd: 1000 } }, keeper);
  });

  it('goes on sale only with a real photo, a price and its defect', async () => {
    const refuse = async (change: object) =>
      (await bed.send('post', 'admin/parts', admin, bed.sheet(change), 409)).reason;
    expect(await refuse({ imageUrl: 'https://elsewhere.example/a.jpg' })).toBe('PART_PHOTO_REQUIRED');
    expect(await refuse({ imageUrl: '' })).toBe('PART_PHOTO_REQUIRED');
    expect(await refuse({ listPriceVnd: 0 })).toBe('PART_PRICE_REQUIRED');
    const conditionId = bed.condition('cosmetic_defect');
    expect(await refuse({ conditionId })).toBe('PART_DEFECT_REQUIRED');
    const defect = { place: 'Mũi kiếm', severity: 'light', effect: 'Không ảnh hưởng lắp ráp' };
    expect(await bed.add({ conditionId, defect })).toMatchObject({ defect });
  });

  it('refuses what does not exist or contradicts itself', async () => {
    const refuse = async (change: object) =>
      (await bed.send('post', 'admin/parts', admin, bed.sheet(change), 400)).reason;
    expect(await refuse({ categoryId: 999_999 })).toBe('CATEGORY_UNKNOWN');
    expect(await refuse({ conditionId: 999_999 })).toBe('PART_CONDITION_UNKNOWN');
    expect(await refuse({ compatibility: [{ modelId: 999_999, status: 'confirmed' }] })).toBe('MODEL_UNKNOWN');
    const { id: modelId } = await bed.addModel();
    expect(await refuse({ compatibility: [{ modelId, status: 'conditional', note: ' ' }] })).toBe(
      'PART_CONDITION_UNSAID',
    );
    await refuse({ listPriceVnd: -1 });
    await refuse({ costVnd: 1 });
  });

  it('takes photos from staff', async () => {
    const send = (name: string, content: Buffer) =>
      bed.request('post', 'admin/parts/pictures', collaborator).attach('files', content, name);
    const { status, body } = await send('a.png', png('sword'));
    expect({ status, body: body as object }).toMatchObject({ status: 201, body: [expect.any(String)] });
    expect(await bed.add({ imageUrl: (body as string[])[0] })).toMatchObject({ status: 'selling' });
    expect((await send('a.png', Buffer.from('no picture'))).status).toBe(400);
  });

  it('names a photo that cannot be opened', async () => {
    const noise = { type: 'gaussian', mean: 128, sigma: 30 } as const;
    const photo = sharp({ create: { width: 200, height: 200, channels: 3, background: '#c33', noise } });
    const whole = await photo
      .withExif({ IFD0: { Copyright: 'x' } })
      .jpeg()
      .toBuffer();
    const broken = whole.subarray(0, whole.length / 2);
    const answer = await bed.request('post', 'admin/parts/pictures', admin).attach('files', broken, 'a.jpg');
    expect({ status: answer.status, body: answer.body as object }).toMatchObject({
      ...{ status: 400, body: { reason: 'INVALID_IMAGE_CONTENT' } },
    });
  });
});

describe('changing a part', () => {
  it('keeps who changed the price, the status and the categories, and what they were', async () => {
    const { id } = await bed.add();
    const change = { listPriceVnd: 170_000, status: 'hidden', extraCategoryIds: [bed.category('CB')] };
    expect(await bed.edit(id, change)).toMatchObject({ ...change, version: 2, salePriceVnd: 170_000 });
    const history = await bed.send<PartHistoryDto>('get', `admin/parts/${id}/history`, admin);
    expect(history.items).toMatchObject([
      {
        action: 'parts.edit',
        actorName: 'Lê Bảo',
        changes: {
          listPriceVnd: { from: 150_000, to: 170_000 },
          status: { from: 'selling', to: 'hidden' },
          extraCategoryIds: { from: [], to: [bed.category('CB')] },
        },
      },
      { action: 'parts.add' },
    ]);
    // Nothing changed, so nothing is written.
    expect(await bed.edit(id, {})).toMatchObject({ version: 2 });
  });

  it('is refused when somebody else saved since', async () => {
    const { id } = await bed.add();
    await bed.edit(id, { name: 'Trước' });
    expect(await bed.edit(id, { name: 'Sau', version: 1 }, admin, 409)).toMatchObject({ reason: 'PART_CHANGED' });
    await bed.send('get', 'admin/parts/999999', admin, undefined, 404);
  });

  it('lets staff correct photos, texts and models of a part on sale, and nothing else', async () => {
    const [{ id }, model] = [await bed.add(), await bed.addModel()];
    const change = {
      description: 'Còn mới',
      images: ['/uploads/side.webp'],
      compatibility: [{ modelId: model.id, status: 'unconfirmed', note: null }],
    };
    expect(await bed.edit(id, change, collaborator)).toMatchObject({
      ...{ description: 'Còn mới', images: ['/uploads/side.webp'] },
      compatibility: [{ modelId: model.id, status: 'unconfirmed' }],
    });
    for (const refused of [{ name: 'Khác' }, { listPriceVnd: 1 }, { status: 'hidden' }, { warehouseLocation: 'A1' }])
      expect(await bed.edit(id, refused, collaborator, 403)).toMatchObject({ reason: 'PART_FIELD_RESERVED' });
    expect(await bed.edit(id, { warehouseLocation: 'A1' }, keeper)).toMatchObject({ warehouseLocation: 'A1' });
  });

  it('changes the SKU only while nothing happened to the part, and keeps it when the category changes', async () => {
    const fresh = await bed.add({ stock: null });
    expect(fresh.isSkuFixed).toBe(false);
    expect(await bed.edit(fresh.id, { sku: 'KIEM-1' })).toMatchObject({ sku: 'KIEM-1' });
    expect(await bed.edit(fresh.id, { categoryId: bed.category('AC') })).toMatchObject({ sku: 'KIEM-1' });
    const received = await bed.add();
    expect(await bed.edit(received.id, { sku: 'KIEM-2' }, admin, 409)).toMatchObject({ reason: 'SKU_FIXED' });
    expect(await bed.edit(received.id, { status: 'draft' }, admin, 409)).toMatchObject({ reason: 'PART_NOT_DRAFT' });
  });

  it('puts it on sale for a time, and changes or ends the sale', async () => {
    const { id } = await bed.add();
    const sale = { priceVnd: 99_999, startsAt: fromNow(-1), endsAt: fromNow(1) };
    expect(await bed.edit(id, { sale })).toMatchObject({ sale, salePriceVnd: 99_999, listPriceVnd: 150_000 });
    expect(await bed.edit(id, { listPriceVnd: 200_000 })).toMatchObject({ salePriceVnd: 99_999 });
    const running = await app
      .get(Sequelize)
      .query(`SELECT id FROM pricing.product_discount WHERE product_id = :id AND revoked_at IS NULL`, {
        replacements: { id },
        type: QueryTypes.SELECT,
      });
    expect(running).toHaveLength(1);
    const later = { ...sale, startsAt: fromNow(1), endsAt: fromNow(2) };
    expect(await bed.edit(id, { sale: later })).toMatchObject({ sale: later, salePriceVnd: 200_000 });
    expect(await bed.edit(id, { sale: null })).toMatchObject({ sale: null, salePriceVnd: 200_000 });
    const tooHigh = { ...sale, priceVnd: 200_000 };
    expect(await bed.edit(id, { sale: tooHigh }, admin, 400)).toMatchObject({ reason: 'SALE_PRICE_TOO_HIGH' });
  });
});

describe('the stock', () => {
  const move = <T>(id: number, what: string, body: object, actor = keeper, status = what === 'count' ? 200 : 201) =>
    bed.send<T>('post', `admin/part-stock/${id}/${what}`, actor, body, status);
  const receipt = { quantity: 3, unitCostVnd: 70_000, source: 'broken_kit' };

  it('sells out by itself and is on sale again with new units, unless somebody hid the part', async () => {
    const { id } = await bed.add({ stock: null });
    expect(await bed.get(id)).toMatchObject({ status: 'selling', shownStatus: 'sold_out' });
    expect(await move(id, 'receipts', { ...receipt, location: 'Kệ B2' })).toEqual({ partId: id, stock: 3 });
    expect(await bed.get(id)).toMatchObject({ shownStatus: 'selling', warehouseLocation: 'Kệ B2', costVnd: 70_000 });
    await bed.edit(id, { status: 'hidden' });
    await move(id, 'issues', { quantity: 3, expectedStock: 3, reason: 'damaged' });
    await move(id, 'receipts', receipt);
    expect(await bed.get(id)).toMatchObject({ shownStatus: 'hidden', stock: { available: 3 } });
  });

  it('receives once for the same request', async () => {
    const { id } = await bed.add({ stock: null });
    const key = randomUUID();
    const send = () => bed.request('post', `admin/part-stock/${id}/receipts`, keeper, receipt, key);
    await send();
    await send();
    expect(await bed.get(id)).toMatchObject({ stock: { available: 3 } });
  });

  it('goes down by hand only with a reason, never below zero and never over a change of somebody else', async () => {
    const { id } = await bed.add();
    const issue = { quantity: 2, expectedStock: 5, reason: 'display_or_gift', note: 'Tặng khách' };
    expect(await move(id, 'issues', issue)).toEqual({ partId: id, stock: 3 });
    expect(await move(id, 'issues', issue, keeper, 409)).toMatchObject({ reason: 'STOCK_CHANGED' });
    expect(await move(id, 'issues', { ...issue, quantity: 4, expectedStock: 3 }, keeper, 409)).toMatchObject({
      reason: 'STOCK_RANGE',
    });
    await move(id, 'issues', { quantity: 1, expectedStock: 3, reason: 'other' }, keeper, 400);
    const count = { stock: 4, expectedStock: 3, reason: 'count' };
    expect(await move(id, 'count', count, accountant)).toEqual({ partId: id, stock: 4 });
    await move(999_999, 'receipts', receipt, keeper, 404);

    const { items, total } = await bed.send<MovementPageDto>('get', `admin/part-stock/movements?partId=${id}`, admin);
    expect(total).toBe(3);
    expect(items).toMatchObject([
      { quantityChange: 1, stockBefore: 3, stockAfter: 4, reason: 'count', actorName: 'Lê Bảo' },
      { quantityChange: -2, stockBefore: 5, stockAfter: 3, reason: 'display_or_gift', note: 'Tặng khách' },
      { quantityChange: 5, stockBefore: 0, stockAfter: 5, cause: 'stock_import' },
    ]);
    const out = await bed.send<MovementPageDto>('get', `admin/part-stock/movements?partId=${id}&direction=out`, admin);
    expect(out.items).toHaveLength(1);
  });
});

it('finds and sorts parts for staff', async () => {
  const model = await bed.addModel({ name: 'Lữ Bố', aliases: ['Phụng Tiên'] });
  const base = {
    categoryId: bed.category('HU-NANGLUONG'),
    compatibility: [{ modelId: model.id, status: 'unconfirmed' }],
  };
  const cheap = await bed.add({ ...base, name: 'Hiệu ứng lửa', listPriceVnd: 50_000 });
  const empty = await bed.add({ ...base, name: 'Hiệu ứng khói', listPriceVnd: 90_000, stock: null });
  const list = async (query: string) =>
    (await bed.send<PartPageDto>('get', `admin/parts?${query}`, admin)).items.map(({ id }) => id);
  expect(await list('q=phung+tien&sort=price_asc')).toEqual([cheap.id, empty.id]);
  expect(await list(`categoryId=${bed.category('HU')}&sort=price_desc`)).toEqual([empty.id, cheap.id]);
  expect(await list(`modelId=${model.id}&status=sold_out`)).toEqual([empty.id]);
  expect(await list(`modelId=${model.id}&isInStock=true`)).toEqual([cheap.id]);
  expect(await list(`modelId=${model.id}&minPriceVnd=60000`)).toEqual([empty.id]);
  expect(await list(`q=${cheap.sku.replaceAll('-', '').toLowerCase()}`)).toEqual([cheap.id]);
  expect(await list(`modelId=${model.id}&conditionId=${bed.condition('used')}`)).toEqual([]);
});
