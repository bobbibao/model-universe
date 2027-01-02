import { randomUUID } from 'node:crypto';
import { CommandBus } from '@nestjs/cqrs';
import { Sequelize } from 'sequelize-typescript';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type {
  PartSuggestionsDto,
  ShopPartDto,
  ShopPartFiltersDto,
  ShopPartPageDto,
} from '#modules/catalog/parts/dto/part-shop.dto.js';
import type { PartDto } from '#modules/catalog/parts/dto/part.dto.js';
import type { ICheckoutView } from '#modules/sales/checkout/application/queries/checkout.view.js';
import type { IAdminReturnView } from '#modules/sales/returns/application/queries/return.view.js';
import { RecordProviderPaymentCommand } from '#modules/sales/payments/application/commands/record-provider-payment/record-provider-payment.command.js';
import { PAYMENT_GATEWAY } from '#modules/sales/payments/application/ports/payment-gateway.interface.js';
import type { IActor } from '#platform/auth/actor.interface.js';
import { ShippingFacade } from '#modules/sales/shipping/index.js';
import { FakeDelivery } from '#test/fakes/fake-delivery.js';
import { FakePaymentGateway, providerTransaction } from '#test/fakes/fake-payment-gateway.js';
import { addOrder } from '#test/fakes/order-rows.js';
import { addProduct } from '#test/fakes/product-rows.js';
import { insertRow } from '#test/support/insert-row.js';
import { startApi } from '#test/support/test-apps.js';
import { admin, customer, PartsTestbed, stranger } from '../parts-testbed.js';

const DAY_MS = 86_400_000;

let app: Awaited<ReturnType<typeof startApi>>;
let bed: PartsTestbed;
let gateway: FakePaymentGateway;
beforeAll(async () => {
  app = await startApi({
    override: (builder) =>
      builder
        .overrideProvider(PAYMENT_GATEWAY)
        .useValue((gateway = new FakePaymentGateway()))
        .overrideProvider(ShippingFacade)
        .useValue(new FakeDelivery()),
  });
  gateway.isEnabled = true;
  bed = await new PartsTestbed(app).prepare();
});
afterAll(() => app.close());

const list = async (query: string) => bed.send<ShopPartPageDto>('get', `parts?${query}`, null);
const namesIn = async (query: string) => (await list(query)).items.map(({ name }) => name);
const show = (part: PartDto) => bed.send<ShopPartDto>('get', `parts/${part.slug}`, null);

describe('the shelf of loose parts', () => {
  it('has only what is on sale, sold out included, and tells nothing of the inside of the shop', async () => {
    const [code, shown] = ['INSIDE', { sourceNote: 'Mua của anh Nam', warehouseLocation: 'Kệ bí mật' }];
    const models = await Promise.all([
      bed.addModel({ code, name: 'Đúng mẫu', scale: '1/100', series: 'SEED' }),
      bed.addModel({ name: 'Cần gọt chốt' }),
      bed.addModel({ name: 'Chưa thử' }),
      bed.addModel({ name: 'Đã ẩn' }),
    ]);
    const [fits, conditional, unchecked, hidden] = models.map(({ id }) => id);
    const compatibility = [
      { modelId: fits, status: 'confirmed' },
      { modelId: conditional, status: 'conditional', note: 'Gọt chốt 1 mm' },
      { modelId: unchecked, status: 'unconfirmed' },
      { modelId: hidden, status: 'confirmed' },
    ];
    const part = await bed.add({ ...shown, name: 'Khiên chắn', compatibility, joint: '3 mm' });
    const { code: hiddenCode, name } = models[3];
    const nowHidden = { code: hiddenCode, name, brandName: 'Bandai', isActive: false };
    await bed.send('put', `admin/part-models/${hidden!}`, admin, nowHidden);
    for (const status of ['draft', 'hidden', 'discontinued'])
      await bed.add({ name: 'Không thấy', compatibility: [{ modelId: fits, status: 'confirmed' }], status });

    expect(await namesIn(`model=${code}`)).toEqual(['Khiên chắn']);
    const page = await show(part);
    // The bag and orders know only the id.
    expect(await bed.send('get', `parts/${String(part.id)}`, null)).toEqual(page);
    expect(page).toMatchObject({
      ...{ sku: part.sku, listPriceVnd: 150_000, salePriceVnd: 150_000, discountPercent: 0, stock: 5, joint: '3 mm' },
      category: { slug: 'vu-khi-mo-hinh-kiem', name: 'Kiếm' },
      condition: { key: 'new_from_kit', isNew: true },
      models: [
        { code, name: 'Đúng mẫu', status: 'confirmed', scale: '1/100' },
        { name: 'Cần gọt chốt', status: 'conditional', note: 'Gọt chốt 1 mm' },
      ],
    });
    const everything = JSON.stringify([
      page,
      await list(`model=${code}`),
      await bed.send('get', 'parts/filters', null),
    ]);
    for (const secret of ['60000', 'cost', 'Mua của anh Nam', 'Kệ bí mật', 'whole_kit', 'Chưa thử', 'Đã ẩn'])
      expect(everything).not.toContain(secret);

    for (const status of ['hidden', 'discontinued']) {
      await bed.edit(part.id, { status });
      await bed.send('get', `parts/${part.slug}`, null, undefined, 404);
    }
  });

  it('is searched by name, SKU, category and every name of a model, with or without marks', async () => {
    const model = await bed.addModel({ code: 'MG-TQ', name: 'Tào Tháo', nameEn: 'Cao Cao', aliases: ['Mạnh Đức'] });
    const compatibility = [{ modelId: model.id, status: 'confirmed' }];
    const part = await bed.add({ name: 'Áo choàng đỏ', categoryId: bed.category('AC-VAI'), compatibility });
    for (const q of [
      'ao choang do',
      'ÁO CHOÀNG',
      part.sku,
      'choang vai',
      'tao thao',
      'cao cao',
      'manh duc',
      'mg-tq',
      'mgtq',
    ])
      expect(await namesIn(`q=${encodeURIComponent(q)}`)).toContain('Áo choàng đỏ');
    expect(await namesIn('q=tao+thao+kiem')).toEqual([]);
    expect(await namesIn('q=100%25')).toEqual([]);
    const suggestions = await bed.send<PartSuggestionsDto>('get', 'parts/suggestions?q=tao+th', null);
    expect(suggestions).toMatchObject({ parts: [{ slug: part.slug }], models: [{ code: 'MG-TQ' }], categories: [] });
    expect(await bed.send('get', 'parts/suggestions?q=ao+cho', null)).toMatchObject({
      categories: expect.arrayContaining([expect.objectContaining({ slug: 'ao-choang' })]),
    });
  });

  it('is narrowed by several filters: one of each list, all of the lists', async () => {
    const [a, b] = [
      await bed.addModel({ code: 'FA', brandName: 'Kotobukiya', series: 'Frame Arms', scale: '1/100' }),
      await bed.addModel({ code: 'FB', brandName: 'Kotobukiya', series: 'Megami', scale: '1/12' }),
    ];
    const add = (name: string, model: typeof a, change: object = {}) =>
      bed.add({ name, compatibility: [{ modelId: model.id, status: 'confirmed' }], ...change });
    const conditionId = bed.condition('used');
    await add('F1', a, { listPriceVnd: 10_000, categoryId: bed.category('TA-BAN') });
    await add('F2', b, { listPriceVnd: 20_000, categoryId: bed.category('CH'), conditionId });
    await add('F3', b, { listPriceVnd: 30_000, categoryId: bed.category('CH-DUI'), stock: null });
    const brand = 'brandName=Kotobukiya&sort=price_asc';
    expect(await namesIn(brand)).toEqual(['F1', 'F2', 'F3']);
    expect(await namesIn('brandName=Kotobukiya&sort=price_desc')).toEqual(['F3', 'F2', 'F1']);
    expect(await namesIn(`${brand}&category=chan`)).toEqual(['F2', 'F3']);
    expect(await namesIn(`${brand}&category=chan&category=tay`)).toEqual(['F1', 'F2', 'F3']);
    expect(await namesIn(`${brand}&model=FA&model=FB&condition=used`)).toEqual(['F2']);
    expect(await namesIn(`${brand}&scale=1/12&series=Megami&isInStock=true`)).toEqual(['F2']);
    expect(await namesIn(`${brand}&minPriceVnd=15000&maxPriceVnd=25000`)).toEqual(['F2']);
    expect(await namesIn(`${brand}&scale=1/12&series=Frame Arms`)).toEqual([]);
    expect(await namesIn('category=khong-co')).toEqual([]);
    expect(await list(`${brand}&perPage=2&page=2`)).toMatchObject({ total: 3, items: [{ name: 'F3' }] });

    const filters = await bed.send<ShopPartFiltersDto>('get', 'parts/filters', null);
    expect(filters.brandNames).toContain('Kotobukiya');
    expect(filters.categories.find(({ slug }) => slug === 'chan')).toMatchObject({ partCount: 2, parentSlug: null });
    expect(filters.models.find(({ code }) => code === 'FB')).toMatchObject({ partCount: 2 });
  });

  it('shows a part in all its categories, but no hidden category', async () => {
    const top = { parentId: null, code: 'SEC', name: 'Hàng ẩn' };
    const hidden = await bed.send<{ id: number; slug: string }>('post', 'admin/part-categories', admin, top);
    const part = await bed.add({
      name: 'Hai nhóm',
      extraCategoryIds: [bed.category('DC-NUOC'), hidden.id],
    });
    expect(await namesIn('category=decal')).toEqual(['Hai nhóm']);
    expect(await namesIn(`category=${hidden.slug}`)).toEqual(['Hai nhóm']);
    await bed.send('put', `admin/part-categories/${hidden.id}`, admin, { ...top, isActive: false });
    expect(await namesIn(`category=${hidden.slug}`)).toEqual([]);
    expect((await show(part)).categories.map(({ name }) => name)).toEqual(['Kiếm', 'Decal nước']);
    const { categories } = await bed.send<ShopPartFiltersDto>('get', 'parts/filters', null);
    expect(categories.map(({ slug }) => slug)).not.toContain(hidden.slug);
  });

  it('stays apart from the models of the shop', async () => {
    const [part, kit] = [
      await bed.add({ name: 'Chỉ là đồ lẻ' }),
      await addProduct(app.get(Sequelize), { name: 'Kit' }),
    ];
    const models = await bed.send<{ items: { id: number }[] }>('get', 'products?perPage=100', null);
    expect(models.items.map(({ id }) => id)).toContain(kit);
    expect(models.items.map(({ id }) => id)).not.toContain(part.id);
    expect(await namesIn('q=kit')).toEqual([]);
    await bed.send('get', `products/${part.id}`, null, undefined, 404);
  });
});

describe('buying a part', () => {
  const shipping = { recipientName: 'Trần Lan', phone: '0912345678', address: '12 Hai Bà Trưng', city: 'Hà Nội' };
  let sequence = 0;
  const open = (part: PartDto, quantity: number, actor: IActor = customer, unitPriceVnd = part.listPriceVnd) =>
    bed.request('post', 'checkout/sessions', actor, {
      requestKey: `buy-part-${sequence++}`,
      items: [{ productId: part.id, quantity }],
      shipping,
      paymentPlan: 'full',
      expectedTotalVnd: quantity * unitPriceVnd,
    });
  const buy = async (part: PartDto, quantity: number, unitPriceVnd = part.listPriceVnd): Promise<number> => {
    const answer = await open(part, quantity, customer, unitPriceVnd);
    expect(answer.status, JSON.stringify(answer.body)).toBe(201);
    const { id } = answer.body as ICheckoutView;
    const { providerOrderCode, amountVnd } = gateway.created.at(-1)!;
    await app.get(CommandBus).execute(
      new RecordProviderPaymentCommand({
        providerOrderCode,
        amountVnd,
        transactions: [providerTransaction(`FT-${sequence++}`, amountVnd)],
        verifiedBy: 'payos_webhook',
      }),
    );
    const { orderId } = await bed.send<ICheckoutView>('get', `checkout/sessions/${id}`, customer);
    return orderId!;
  };
  const stockOf = async ({ id }: PartDto) => (await bed.get(id)).stock;

  it('goes through the cart of the shop at the price of the part, together with a model', async () => {
    const sale = {
      priceVnd: 99_999,
      startsAt: new Date(Date.now() - DAY_MS).toISOString(),
      endsAt: new Date(Date.now() + DAY_MS).toISOString(),
    };
    const part = await bed.add({ name: 'Mũ sale', sale });
    expect(await show(part)).toMatchObject({ listPriceVnd: 150_000, salePriceVnd: 99_999, discountPercent: 33 });
    expect(await namesIn('isOnSale=true')).toEqual(['Mũ sale']);
    const kit = await addProduct(app.get(Sequelize));
    const items = [
      { productId: part.id, quantity: 2 },
      { productId: kit, quantity: 1 },
    ];
    const quote = await bed.send<{ totalVnd: number }>('post', 'cart/quote', null, { items }, 200);
    expect(quote).toMatchObject({ totalVnd: 2 * 99_999 + 1_000_000 });

    const orderId = await buy(part, 2, 99_999);
    expect(await bed.send('get', `admin/orders/${orderId}`, admin)).toMatchObject({
      items: [{ productId: part.id, productName: 'Mũ sale', quantity: 2, unitPriceVnd: 99_999 }],
    });
    // Still in the shop until it is sent, but nobody else can buy it.
    expect(await stockOf(part)).toEqual({ available: 3, held: 2, physical: 5 });
  });

  it('sells the last unit to one of two customers', async () => {
    const part = await bed.add({ stock: { quantity: 1, unitCostVnd: 60_000 } });
    const answers = await Promise.all([customer, stranger].map((actor) => open(part, 1, actor)));
    expect(answers.map(({ status }) => status).toSorted()).toEqual([201, 400]);
    expect(await stockOf(part)).toEqual({ available: 0, held: 1, physical: 1 });
    expect(await bed.get(part.id)).toMatchObject({ shownStatus: 'sold_out' });
    const winner = answers[0]!.status === 201 ? customer : stranger;
    const { id } = answers.find(({ status }) => status === 201)!.body as ICheckoutView;
    await bed.send('post', `checkout/sessions/${id}/cancel`, winner, {}, 200);
    expect(await stockOf(part)).toEqual({ available: 1, held: 0, physical: 1 });
  });

  it('refuses a part that was hidden while it was in a cart', async () => {
    const part = await bed.add();
    await bed.edit(part.id, { status: 'hidden' });
    expect((await open(part, 1)).status).toBe(400);
    expect(await stockOf(part)).toMatchObject({ available: 5 });
  });

  it('gives the units back when the order is cancelled, and the order keeps what was bought', async () => {
    const part = await bed.add({ name: 'Tên khi mua' });
    const orderId = await buy(part, 2);
    await bed.edit(part.id, { name: 'Tên mới', listPriceVnd: 1_000_000 });
    const status = { status: 'CANCELLED', reason: 'out_of_stock' };
    await bed.send('put', `admin/orders/${orderId}/status`, admin, status);
    expect(await stockOf(part)).toEqual({ available: 5, held: 0, physical: 5 });
    expect(await bed.send('get', `admin/orders/${orderId}`, admin)).toMatchObject({
      items: [{ productName: 'Tên khi mua', unitPriceVnd: 150_000 }],
    });
    const movements = await bed.send<{ items: object[] }>('get', `admin/part-stock/movements?partId=${part.id}`, admin);
    expect(movements.items.length).toBeGreaterThanOrEqual(3);
    expect(movements.items[0]).toMatchObject({ quantityChange: 2, stockAfter: 5, cause: 'order', causeId: orderId });
  });

  it('takes units back from a customer only after the shop saw them', async () => {
    const part = await bed.add();
    const paid = { status: 'DELIVERED', payment_status: 'PAID', delivered_at: new Date() };
    const order = await addOrder(app.get(Sequelize), [part.id], paid);
    const video = await insertRow(app.get(Sequelize), 'media.media_object', {
      uploaded_by_user_id: customer.userId,
      purpose: 'return',
      upload_id: randomUUID(),
      key: randomUUID(),
      original_name: 'unboxing',
      mime_type: 'video/mp4',
      size_bytes: 100,
      sha256: randomUUID(),
    });
    const { id, lines } = await bed.send<IAdminReturnView>('post', 'returns', customer, {
      orderId: order.id,
      lines: [{ orderItemId: order.lineIds[0], quantity: 1, reason: 'defective' }],
      note: 'Chốt bị lỏng',
      evidenceIds: [video],
    });
    await bed.send('post', `admin/returns/${id}/confirmation`, admin, {}, 200);
    const lineId = lines[0]!.id;
    const restock = `admin/returns/${id}/items/${lineId}/restock`;
    await bed.send('put', restock, admin, {}, 409);
    expect(await stockOf(part)).toMatchObject({ available: 5 });
    await bed.send('put', `admin/returns/${id}/intake`, admin, {
      decision: 'RECEIVED',
      findings: [{ lineId, condition: 'open_box', refundAmountVnd: 0 }],
    });
    expect(await stockOf(part)).toMatchObject({ available: 5 });
    await bed.send('put', restock, admin, {});
    expect(await stockOf(part)).toMatchObject({ available: 6 });
  });
});
