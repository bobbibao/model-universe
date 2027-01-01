import type { INestApplication } from '@nestjs/common';
import { CommandBus } from '@nestjs/cqrs';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { ICheckoutView } from '#modules/sales/checkout/application/queries/checkout.view.js';
import type { ICartView } from '#modules/sales/checkout/application/queries/quote-cart/quote-cart.query.js';
import type { IGiftView } from '#modules/sales/gifts/application/queries/list-order-gifts/list-order-gifts.query.js';
import type { IGift } from '#modules/sales/gifts/domain/gift.policy.js';
import { RecordProviderPaymentCommand } from '#modules/sales/payments/application/commands/record-provider-payment/record-provider-payment.command.js';
import { PAYMENT_GATEWAY } from '#modules/sales/payments/application/ports/payment-gateway.interface.js';
import { ShippingFacade } from '#modules/sales/shipping/index.js';
import type { IActor } from '#platform/auth/actor.interface.js';
import { FakeDelivery } from '#test/fakes/fake-delivery.js';
import { FakePaymentGateway, providerTransaction } from '#test/fakes/fake-payment-gateway.js';
import { addProduct } from '#test/fakes/product-rows.js';
import { signedInAs } from '#test/support/fake-actor.resolver.js';
import { startApi } from '#test/support/test-apps.js';

const PRICE = 1_000_000;
const ADMIN: IActor = { userId: 3, role: 'ADMIN' };
const CUSTOMER: IActor = { userId: 1, role: 'USER' };
const GIFTS = '/api/v1/admin/gifts';
const KEYCHAIN = {
  ...{ name: 'Móc khóa', imageUrl: null, minOrderVnd: 0, productIds: [] as number[] },
  ...{ isPerItem: false, isActive: true },
};
const shipping = { recipientName: 'Trần Lan', phone: '0912345678', address: '12 Hai Bà Trưng', city: 'Hà Nội' };

let app: INestApplication<App>;
let sequelize: Sequelize;
let gateway: FakePaymentGateway;
let productId: number;
let sequence = 0;

beforeAll(async () => {
  app = await startApi({
    override: (builder) =>
      builder
        .overrideProvider(PAYMENT_GATEWAY)
        .useValue((gateway = new FakePaymentGateway()))
        .overrideProvider(ShippingFacade)
        .useValue(new FakeDelivery()),
  });
  sequelize = app.get(Sequelize);
  await sequelize.query(`INSERT INTO identity."user"
      (id, email, password_hash, first_name, last_name, created_at, updated_at)
    SELECT id, id || '@test.example', '-', 'Test', 'User', now(), now() FROM unnest(ARRAY[1, 3]) id`);
});
afterAll(() => app.close());
beforeEach(async () => {
  gateway.isEnabled = true;
  await sequelize.query('DELETE FROM checkout.checkout_session; DELETE FROM gifts.gift');
  productId = await addProduct(sequelize);
});

const http = () => request(app.getHttpServer());
const send = async <T>(path: string, body: object, status: number, actor: IActor = CUSTOMER): Promise<T> => {
  const headers = { ...signedInAs(actor), 'Idempotency-Key': `gift-${sequence++}` };
  const response = await http().post(path).set(headers).send(body);
  expect(response.status, JSON.stringify(response.body)).toBe(status);
  return response.body as T;
};
const addGift = (terms: object = {}, stock = 5) => send<IGift>(GIFTS, { ...KEYCHAIN, stock, ...terms }, 201, ADMIN);
const listGifts = async () => (await http().get(GIFTS).set(signedInAs(ADMIN)).expect(200)).body as IGiftView[];
const countsOf = async (id: number) => {
  const gift = (await listGifts()).find((found) => found.id === id);
  return [gift?.stock, gift?.givenCount];
};
const quote = (quantity = 2) => send<ICartView>('/api/v1/cart/quote', { items: [{ productId, quantity }] }, 200);
const order = (change: object = {}) => ({
  ...{ requestKey: `gift-order-${sequence++}`, items: [{ productId, quantity: 2 }], shipping },
  ...{ paymentPlan: 'deposit', expectedTotalVnd: 2 * PRICE, ...change },
});
const orderGifts = async (id: number | null) => {
  const [row] = await sequelize.query<{ gifts: object[] }>('SELECT gifts FROM orders."order" WHERE id = :id', {
    replacements: { id },
    type: QueryTypes.SELECT,
  });
  return row?.gifts;
};
const open = () => send<ICheckoutView>('/api/v1/checkout/sessions', order(), 201);
const read = async (id: number) =>
  (await http().get(`/api/v1/checkout/sessions/${id}`).set(signedInAs(CUSTOMER)).expect(200)).body as ICheckoutView;
const pay = () =>
  app.get(CommandBus).execute(
    new RecordProviderPaymentCommand({
      providerOrderCode: gateway.created.at(-1)!.providerOrderCode,
      amountVnd: 200_000,
      transactions: [providerTransaction(`FT-GIFT-${sequence++}`, 200_000)],
      verifiedBy: 'payos_webhook',
    }),
  );
const endCountdown = async (id: number) => {
  await sequelize.query(
    `UPDATE checkout.checkout_session SET expires_at = now() - interval '1 second' WHERE id = :id`,
    { replacements: { id } },
  );
  expect((await read(id)).status).toBe('EXPIRED');
};

describe('an admin', () => {
  it('is the only one who manages the gifts', async () => {
    const { id } = await addGift();
    for (const role of ['STAFF', 'USER'] as const) {
      const actor = signedInAs({ userId: 1, role });
      await http().get(GIFTS).set(actor).expect(403);
      await http()
        .post(GIFTS)
        .set(actor)
        .send({ ...KEYCHAIN, stock: 1 })
        .expect(403);
      await http().put(`${GIFTS}/${id}`).set(actor).send(KEYCHAIN).expect(403);
      await http().post(`${GIFTS}/${id}/stock`).set(actor).send({ change: 1 }).expect(403);
      await http().delete(`${GIFTS}/${id}`).set(actor).expect(403);
    }
  });

  it('adds, changes, restocks and deletes a gift, and each of it is on record', async () => {
    const added = await addGift({ productIds: [productId, productId] });
    expect((await listGifts())[0]).toMatchObject({
      ...KEYCHAIN,
      productIds: [productId],
      products: [{ id: productId }],
    });

    const change = (body: object) => http().put(`${GIFTS}/${added.id}`).set(signedInAs(ADMIN)).send(body);
    expect((await change({ ...KEYCHAIN, name: 'Sticker' }).expect(200)).body).toMatchObject({
      name: 'Sticker',
      stock: 5,
    });
    expect((await change({ ...KEYCHAIN, productIds: [999_999] }).expect(400)).body).toMatchObject({
      reason: 'GIFT_PRODUCT_INVALID',
    });
    expect(await send(`${GIFTS}/${added.id}/stock`, { change: 7 }, 200, ADMIN)).toMatchObject({ stock: 12 });
    expect(await send(`${GIFTS}/${added.id}/stock`, { change: -13 }, 409, ADMIN)).toMatchObject({
      reason: 'GIFT_STOCK_TOO_LOW',
    });
    await http().delete(`${GIFTS}/${added.id}`).set(signedInAs(ADMIN)).expect(204);
    await http().delete(`${GIFTS}/${added.id}`).set(signedInAs(ADMIN)).expect(404);
    const audited = await sequelize.query<{ action: string }>(
      `SELECT action FROM audit.audit_event WHERE entity_type = 'gift' AND entity_id = :id ORDER BY action`,
      { replacements: { id: String(added.id) }, type: QueryTypes.SELECT },
    );
    expect(audited.map(({ action }) => action)).toEqual([
      ...['gifts.add', 'gifts.change', 'gifts.changeStock', 'gifts.remove'],
    ]);
  });
});

describe('a customer', () => {
  it('sees the gifts of a product and of the cart, and pays nothing for them', async () => {
    const all = await addGift();
    await addGift({ name: 'Hộp trưng bày', minOrderVnd: 3 * PRICE });
    await addGift({ name: 'Đang tắt', isActive: false });
    const shown = (await http().get('/api/v1/gifts').query({ productId }).expect(200)).body as { name: string }[];
    expect(shown.map(({ name }) => name)).toEqual(['Móc khóa', 'Hộp trưng bày']);
    const partnerProduct = await addProduct(sequelize, { stock: 0 });
    expect(
      (
        await http()
          .get('/api/v1/gifts')
          .query({ productId: partnerProduct + 1000 })
          .expect(200)
      ).body,
    ).toEqual([]);
    expect(await quote()).toMatchObject({
      gifts: [{ giftId: all.id, name: 'Móc khóa', imageUrl: null, quantity: 1 }],
      totalVnd: 2 * PRICE,
    });
    expect((await quote(3)).gifts).toHaveLength(2);
  });

  it('sees the gift of a group on the products that join it later, and a mark on their cards', async () => {
    const terms = { itemTypes: ['preowned'], brandNames: ['Motor Nuclear'] };
    await addGift({ name: 'Kẹp tiền', ...terms });
    const inGroup = { condition: 'used', brand_name: 'Motor Nuclear' };
    const [joined, soldOut, other] = await Promise.all([
      addProduct(sequelize, inGroup),
      addProduct(sequelize, { ...inGroup, stock: 0 }),
      addProduct(sequelize, { brand_name: 'Motor Nuclear' }),
    ]);
    expect((await http().get('/api/v1/gifts').query({ productId: joined }).expect(200)).body).toMatchObject([
      { name: 'Kẹp tiền' },
    ]);
    const marked = async () =>
      (
        await http()
          .get('/api/v1/gifts/products')
          .query({ ids: [joined, soldOut, other, productId].join(',') })
          .expect(200)
      ).body as object;
    expect(await marked()).toEqual({ productIds: [joined] });
    // Comes only with an order of more than any of them costs.
    await addGift({ name: 'Hộp', minOrderVnd: PRICE + 1 });
    expect(await marked()).toEqual({ productIds: [joined] });
    await addGift({ name: 'Móc', minOrderVnd: PRICE });
    expect(await marked()).toEqual({ productIds: [productId, joined, other] });
    for (const ids of ['', 'a', '1,,2', Array.from({ length: 101 }, (_, index) => index + 1).join(',')])
      await http().get('/api/v1/gifts/products').query({ ids }).expect(400);
    expect((await listGifts()).find(({ name }) => name === 'Kẹp tiền')).toMatchObject({
      ...{ ...terms, modelKinds: [], categoryIds: [], productIds: [] },
    });
  });

  it('is asked again when a gift they saw is gone', async () => {
    const { id } = await addGift({}, 1);
    const { quote: seen } = await quote();
    await send(`${GIFTS}/${id}/stock`, { change: -1 }, 200, ADMIN);
    expect(await send('/api/v1/checkout/sessions', order({ quoteId: seen?.id }), 409)).toMatchObject({
      reason: 'PRICE_CHANGED',
    });
  });
});

describe('an order', () => {
  it('takes its gifts, keeps their names, and gives them back when it is cancelled', async () => {
    gateway.isEnabled = false;
    const { id } = await addGift({ isPerItem: true });
    const { orderId } = await send<{ orderId: number }>('/api/v1/orders', order(), 201);
    expect(await countsOf(id)).toEqual([3, 2]);
    await http()
      .put(`${GIFTS}/${id}`)
      .set(signedInAs(ADMIN))
      .send({ ...KEYCHAIN, name: 'Khác' })
      .expect(200);
    const given = [{ giftId: id, name: 'Móc khóa', imageUrl: null, quantity: 2 }];
    for (const [path, actor] of [
      [`/api/v1/orders/${orderId}`, CUSTOMER],
      [`/api/v1/admin/orders/${orderId}`, ADMIN],
    ] as const)
      expect((await http().get(path).set(signedInAs(actor)).expect(200)).body).toMatchObject({ gifts: given });
    await http()
      .put(`/api/v1/orders/${orderId}/cancel`)
      .set(signedInAs(CUSTOMER))
      .send({ reason: 'changed_mind' })
      .expect(200);
    expect(await countsOf(id)).toEqual([5, 0]);
  });

  it('gives the last gift to one of two customers who order at once', async () => {
    gateway.isEnabled = false;
    const { id } = await addGift({}, 1);
    const other = await addProduct(sequelize);
    await sequelize.query(`INSERT INTO identity."user"
        (id, email, password_hash, first_name, last_name, created_at, updated_at)
      VALUES (4, '4@test.example', '-', 'Test', 'User', now(), now()) ON CONFLICT DO NOTHING`);
    const placed = await Promise.all([
      send<{ orderId: number }>('/api/v1/orders', order(), 201),
      send<{ orderId: number }>('/api/v1/orders', order({ items: [{ productId: other, quantity: 2 }] }), 201, {
        ...{ userId: 4, role: 'USER' },
      }),
    ]);
    const gifts = await Promise.all(placed.map(({ orderId }) => orderGifts(orderId)));
    expect(gifts.flat()).toHaveLength(1);
    expect(await countsOf(id)).toEqual([0, 1]);
  });
});

describe('a checkout with a QR', () => {
  it('holds the gifts, and the paid order has them although the shop took them off meanwhile', async () => {
    const { id } = await addGift();
    const checkout = await open();
    expect(await countsOf(id)).toEqual([4, 1]);
    await http()
      .put(`${GIFTS}/${id}`)
      .set(signedInAs(ADMIN))
      .send({ ...KEYCHAIN, isActive: false })
      .expect(200);
    await pay();
    expect(await orderGifts((await read(checkout.id)).orderId)).toEqual([
      { giftId: id, name: 'Móc khóa', imageUrl: null, quantity: 1 },
    ]);
    expect(await countsOf(id)).toEqual([4, 1]);
  });

  it('gives them back when its time is over; late money gets what is still there', async () => {
    const { id } = await addGift({}, 1);
    const first = await open();
    await endCountdown(first.id);
    expect(await countsOf(id)).toEqual([1, 0]);
    await pay();
    expect(await orderGifts((await read(first.id)).orderId)).toHaveLength(1);
    expect(await countsOf(id)).toEqual([0, 1]);

    productId = await addProduct(sequelize);
    const second = await open();
    await endCountdown(second.id);
    await pay();
    expect(await orderGifts((await read(second.id)).orderId)).toEqual([]);
  });
});
