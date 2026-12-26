import type { INestApplication } from '@nestjs/common';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { SHIPPING_OPTIONS } from '#modules/sales/shipping/application/settings/ports/shipping-options.interface.js';
import type { IOrderDeliveryView } from '#modules/sales/shipping/application/shipments/queries/shipment.view.js';
import { ShippingFacade } from '#modules/sales/shipping/index.js';
import {
  type ISuperAiOptions,
  SUPERAI_OPTIONS,
} from '#modules/sales/shipping/infrastructure/superai/superai-options.interface.js';
import type { IActor } from '#platform/auth/actor.interface.js';
import { CARTONS } from '#test/fakes/cartons.js';
import { addOrder as addOrderRow } from '#test/fakes/order-rows.js';
import { addProduct } from '#test/fakes/product-rows.js';
import { accepted, refused, SuperAiServer } from '#test/fakes/superai.server.js';
import { signedInAs } from '#test/support/fake-actor.resolver.js';
import { startApi } from '#test/support/test-apps.js';

const customer: IActor = { userId: 1, role: 'USER' };
const stranger: IActor = { userId: 2, role: 'USER' };
const staff: IActor = { userId: 8, role: 'STAFF' };
const admin: IActor = { userId: 9, role: 'ADMIN' };
const WEBHOOK = '/api/shipping/superai/webhook';

const address = {
  provinceCode: '1',
  provinceName: 'Thành phố Hà Nội',
  districtCode: '2',
  districtName: 'Quận Ba Đình',
  communeCode: '3',
  communeName: 'Phường Kim Mã',
  street: '12 Kim Mã',
  latitude: null,
  longitude: null,
};
const origin = {
  warehouseCode: 'WH-1',
  provinceName: 'Thành phố Hồ Chí Minh',
  districtName: 'Quận 3',
  defaultPackage: { weightGram: 1200, lengthCm: 40, widthCm: 30, heightCm: 15 },
  autoCreate: false,
};

const server = new SuperAiServer();
const superAi: { -readonly [K in keyof ISuperAiOptions]: ISuperAiOptions[K] } = {
  token: undefined,
  previousToken: undefined,
  baseUrl: '',
  mode: 'simulate',
};
let app: INestApplication<App>;
let sequelize: Sequelize;
let shipping: ShippingFacade;
let productId: number;
let booked = 0;

beforeAll(async () => {
  superAi.baseUrl = (await server.start()).baseUrl;
  app = await startApi({
    override: (builder) =>
      builder
        .overrideProvider(SUPERAI_OPTIONS)
        .useValue(superAi)
        .overrideProvider(SHIPPING_OPTIONS)
        .useValue({
          codLimitVnd: 50_000_000,
          webhookToken: 'secret',
          webhookUrl: `https://shop.example${WEBHOOK}?token=secret`,
        }),
  });
  sequelize = app.get(Sequelize);
  shipping = app.get(ShippingFacade);
  await sequelize.query(`INSERT INTO identity."user"
      (id, email, password_hash, first_name, last_name, created_at, updated_at)
    SELECT id, id || '@test.example', '-', 'Test', 'User', now(), now() FROM unnest(ARRAY[1, 2, 8, 9]) id`);
  for (const carton of CARTONS) await call('put', 'admin/shipping/cartons', { body: carton });
  await call('put', 'admin/shipping/origin', { body: origin });
});
afterAll(async () => {
  await app.close();
  await server.stop();
});
beforeEach(async () => {
  Object.assign(superAi, { token: undefined, mode: 'simulate' });
  server.calls.length = 0;
  server.answers.clear();
  await sequelize.query('TRUNCATE outbox.messages');
  productId = await addProduct(sequelize, { stock: 3, sold: 2 });
});

interface ICall {
  readonly body?: object;
  readonly status?: number;
  readonly actor?: IActor;
}
type Answer = IOrderDeliveryView & { readonly reason?: string };
const call = async <T = Answer>(
  method: 'get' | 'post' | 'put',
  path: string,
  { body, status = 200, actor = admin }: ICall = {},
): Promise<T> => {
  const response = await request(app.getHttpServer())[method](`/api/v1/${path}`).set(signedInAs(actor)).send(body);
  expect(response.status, JSON.stringify(response.body)).toBe(status);
  return response.body as T;
};

/** 200,000 of 1,000,000 VND is paid. `quantity` large products need more than one parcel. */
const addOrder = async ({
  quantity = 1,
  ...columns
}: Readonly<Record<string, unknown>> & { quantity?: number } = {}) => {
  const packaging = {
    lengthCm: 30,
    widthCm: 20,
    heightCm: 10,
    weightGram: 4000,
    fragile: false,
    orientation: 'any',
  } as const;
  const lineTotalVnd = 1_000_000;
  // Quoted without SuperAI, as in a shop without its key.
  const { token } = superAi;
  superAi.token = undefined;
  const quote = await shipping.quote([{ productId, name: 'RX-78-2', quantity, lineTotalVnd, packaging }], address);
  superAi.token = token;
  const { id } = await addOrderRow(sequelize, [productId], {
    fulfillment_method: 'COURIER_COD',
    prepaid_vnd: 200_000,
    address: address.street,
    ward: address.communeName,
    district: address.districtName,
    city: address.provinceName,
    province_code: '1',
    district_code: '2',
    commune_code: '3',
    shipping_quote: JSON.stringify(quote),
    ...columns,
  });
  return id;
};
let keys = 0;
const book = (orderId: number, body: object = {}, options: ICall = {}) =>
  call('post', `admin/orders/${orderId}/shipments`, {
    actor: staff,
    ...options,
    body: { requestKey: `request-${++keys}`, ...body },
  });

const goLive = () => {
  Object.assign(superAi, { token: 'token-1', mode: 'live' });
  const quoted = { carrier_id: 10, carrier_name: 'SPX Express', shipment_fee: 30_000, insurance_fee: 0 };
  server.answers.set('POST /orders/price', () => accepted({ services: [quoted] }));
  server.answers.set('POST /orders/create', () =>
    accepted({
      superai_code: `S${++booked}`,
      carrier_id: 10,
      carrier_name: 'SPX',
      carrier_code: `C${booked}`,
      fee: 30_000,
    }),
  );
  server.answers.set('POST /orders/cancel', () => accepted(null));
};
const callsTo = (path: string) => server.calls.filter((made) => made.path.split('?')[0] === path);
const reportAs = (status: string, updatedAt = '2027-01-02T09:00:00+07:00') => {
  server.answers.set('GET /orders/info', () => accepted({ order: { carrier_id: 10, status, updated_at: updatedAt } }));
};

const select = <T extends object>(query: string) => sequelize.query<T>(query, { type: QueryTypes.SELECT });
const orderOf = async (id: number) =>
  (
    await select<object>(`SELECT status, confirmed_at IS NOT NULL AS confirmed FROM orders."order" WHERE id = ${id}`)
  )[0];
const events = async () =>
  (await select<{ topic: string }>('SELECT topic FROM outbox.messages ORDER BY seq')).map(({ topic }) => topic);

describe('access', () => {
  it('lets staff book and an admin change; a customer sees only their own parcels', async () => {
    const id = await addOrder();
    await call('get', `admin/orders/${id}/shipments`, { actor: customer, status: 403 });
    await book(id, {}, { actor: customer, status: 403 });
    const { shipments } = await book(id);
    const path = `admin/orders/${id}/shipments/${shipments[0]!.id}`;
    await call('post', `${path}/cancel`, { actor: staff, body: { reason: 'Khách đổi ý' }, status: 403 });
    await call('post', `${path}/status`, { actor: staff, body: { status: 'PICKED_UP' }, status: 403 });
    for (const other of [stranger, admin]) await call('get', `orders/${id}/shipments`, { actor: other, status: 404 });
    await call('post', `orders/${id}/shipments/refresh`, { actor: stranger, status: 404 });
    const own = await call<object[]>('get', `orders/${id}/shipments`, { actor: customer });
    expect(own).toMatchObject([
      { status: 'AWAITING_PICKUP', codAmountVnd: 800_000, history: [{ status: 'AWAITING_PICKUP' }] },
    ]);
    expect(own[0]).not.toHaveProperty('shippingFeeVnd');
    expect(own[0]).not.toHaveProperty('recipient');
  });
});

describe('booking', () => {
  it('confirms the order, collects what is left and makes one waybill for one request', async () => {
    const id = await addOrder();
    const first = await book(id, { requestKey: `same-key-${id}` });
    expect(first).toMatchObject({
      shipments: [
        { shopCode: `MU${id}`, mode: 'simulate', codAmountVnd: 800_000, package: { declaredValueVnd: 1_000_000 } },
      ],
      plan: { version: 1 },
    });
    expect((await book(id, { requestKey: `same-key-${id}` })).shipments).toHaveLength(1);
    expect(await book(id, {}, { status: 409 })).toMatchObject({ reason: 'WAYBILL_EXISTS' });
    expect(await book(await addOrder(), { requestKey: `same-key-${id}` }, { status: 409 })).toMatchObject({
      reason: 'REQUEST_KEY_REUSED',
    });
    expect(await orderOf(id)).toEqual({ status: 'PROCESSING', confirmed: true });
    expect(await events()).toEqual(['orders.OrderConfirmed.v1', 'shipping.WaybillBooked.v1']);
  });

  it.each([
    ['PREPAYMENT_REQUIRED', { prepaid_vnd: 0 }],
    ['PREPAYMENT_REQUIRED', { status: 'SHIPPED' }],
    ['NOT_FOR_COURIER', { fulfillment_method: 'DIRECT_MEETING' }],
    ['CANCEL_REQUEST_PENDING', { cancel_request: JSON.stringify({ status: 'PENDING' }) }],
    ['ADDRESS_INCOMPLETE', { ward: null }],
    ['COD_LIMIT', { total_vnd: 60_000_000 }],
  ])('is refused with %s', async (reason, columns) => {
    const id = await addOrder(columns);
    expect(await book(id, {}, { status: 409 })).toMatchObject({ reason });
    // Nothing of it stays, not even the confirmation.
    expect(await orderOf(id)).toMatchObject({ confirmed: false });
  });

  it('is refused for goods that are set aside and for a parcel nobody planned', async () => {
    const id = await addOrder();
    expect(await book(id, { parcelIndex: 2 }, { status: 400 })).toMatchObject({ reason: 'PARCEL_UNKNOWN' });
    await sequelize.query(`UPDATE products.product SET inventory_status = 'quarantine' WHERE id = ${productId}`);
    expect(await book(id, {}, { status: 409 })).toMatchObject({ reason: 'STOCK_HELD' });
  });

  it('needs the measured package for an order without a plan', async () => {
    const id = await addOrder({ shipping_quote: null });
    expect(await book(id, {}, { status: 409 })).toMatchObject({ reason: 'PACKAGE_REQUIRED' });
    const measured = { weightGram: 900, lengthCm: 30, widthCm: 20, heightCm: 10 };
    expect(await book(id, { package: measured })).toMatchObject({ plan: null, shipments: [{ package: measured }] });
  });

  it('splits what the couriers collect over the parcels, to the last VND', async () => {
    const id = await addOrder({ quantity: 7, prepaid_vnd: 200_001 });
    const { plan } = await call('get', `admin/orders/${id}/shipments`, { actor: staff });
    // The event of the order plans it; until then the first waybill does.
    expect(plan).toBeNull();
    const count = (await book(id)).plan!.plan.parcels.length;
    expect(count).toBeGreaterThan(1);
    for (let parcelIndex = 2; parcelIndex <= count; parcelIndex++) await book(id, { parcelIndex });
    const { shipments } = await call('get', `admin/orders/${id}/shipments`);
    expect(shipments.map(({ shopCode }) => shopCode).toReversed()).toEqual(
      Array.from({ length: count }, (_, index) => `MU${id}-K${index + 1}`),
    );
    expect(shipments.reduce((sum, { codAmountVnd }) => sum + codAmountVnd, 0)).toBe(799_999);
  });
});

describe('a real carrier', () => {
  it('is called once for two people who book the same parcel', async () => {
    goLive();
    const id = await addOrder();
    const answers = await Promise.all(
      [1, 2].map((index) =>
        request(app.getHttpServer())
          .post(`/api/v1/admin/orders/${id}/shipments`)
          .set(signedInAs(staff))
          .send({ requestKey: `both-${id}-${index}` }),
      ),
    );
    expect(answers.map(({ status }) => status).toSorted()).toEqual([200, 409]);
    expect(callsTo('/orders/create')).toHaveLength(1);
  });

  it('may refuse: the parcel stays free and staff hear why', async () => {
    goLive();
    const id = await addOrder();
    server.answers.set('POST /orders/create', () => refused('Địa chỉ không hợp lệ'));
    await book(id, {}, { status: 409 });
    expect((await call('get', `admin/orders/${id}/shipments`)).shipments).toEqual([]);
    expect(await events()).toContain('shipping.WaybillFailed.v1');
    goLive();
    expect((await book(id)).shipments).toMatchObject([{ shopCode: `MU${id}`, status: 'AWAITING_PICKUP' }]);
  });

  it('is waited for: nobody corrects or cancels a waybill that is being made', async () => {
    const id = await addOrder();
    const { shipments } = await book(id);
    const waybill = shipments[0]!.id;
    await sequelize.query(`UPDATE shipping.order_shipment
      SET status = 'CREATED', tracking_number = NULL, created_at = now() WHERE id = ${waybill}`);
    const path = `admin/orders/${id}/shipments/${waybill}`;
    const inProgress = { reason: 'WAYBILL_IN_PROGRESS' };
    const status = { status: 'AWAITING_PICKUP' };
    expect(await call('post', `${path}/status`, { body: status, status: 409 })).toMatchObject(inProgress);
    expect(await call('post', `${path}/cancel`, { body: { reason: 'Đổi ý' }, status: 409 })).toMatchObject(inProgress);
  });

  it('may stay silent: nobody books again before staff looked the waybill up', async () => {
    goLive();
    const id = await addOrder();
    server.answers.set('POST /orders/create', () => ({ status: 502, body: {} }));
    expect(await book(id, {}, { status: 503 })).toMatchObject({ reason: 'WAYBILL_UNANSWERED' });
    goLive();
    expect(await book(id, {}, { status: 409 })).toMatchObject({ reason: 'WAYBILL_EXISTS' });
    const { shipments } = await call('get', `admin/orders/${id}/shipments`);
    expect(shipments).toMatchObject([{ status: 'CREATED', isUnanswered: true, trackingNumber: null }]);
    // Neither before nor after a correction by hand is the order cancelled while a courier may come.
    const cancellation = { status: 'CANCELLED', reason: 'out_of_stock' };
    const cancelOrder = () => call('put', `admin/orders/${id}/status`, { body: cancellation, status: 409 });
    expect(await cancelOrder()).toMatchObject({ reason: 'WAYBILL_UNANSWERED' });
    await call('post', `admin/orders/${id}/shipments/${shipments[0]!.id}/status`, {
      body: { status: 'AWAITING_PICKUP' },
    });
    expect(await cancelOrder()).toMatchObject({ reason: 'WAYBILL_UNANSWERED' });
    await call('post', `admin/orders/${id}/shipments/${shipments[0]!.id}/cancel`, {
      body: { reason: 'SuperAI không có' },
    });
    expect((await book(id)).shipments[0]).toMatchObject({ shopCode: `MU${id}-2`, status: 'AWAITING_PICKUP' });
  });

  it('takes the waybill back before the order is cancelled, but not a parcel it has', async () => {
    goLive();
    const id = await addOrder();
    await book(id);
    const cancellation = { status: 'CANCELLED', reason: 'out_of_stock' };
    server.answers.set('POST /orders/cancel', () => refused('Đơn đã lấy hàng'));
    await call('put', `admin/orders/${id}/status`, { body: cancellation, status: 409 });
    expect(await orderOf(id)).toMatchObject({ status: 'PROCESSING' });
    goLive();
    await call('put', `admin/orders/${id}/status`, { body: cancellation });
    expect(await orderOf(id)).toMatchObject({ status: 'CANCELLED' });
    expect((await call('get', `admin/orders/${id}/shipments`)).shipments).toMatchObject([{ status: 'CANCELLED' }]);
  });
});

describe('tracking', () => {
  const notify = (body: object, token = 'secret') =>
    request(app.getHttpServer()).post(`${WEBHOOK}?token=${token}`).send(body);

  it('needs the secret and acknowledges what is not about a parcel of the shop', async () => {
    expect((await notify({}, 'wrong')).status).toBe(401);
    expect((await request(app.getHttpServer()).get(WEBHOOK)).status).toBe(401);
    expect((await request(app.getHttpServer()).get(`${WEBHOOK}?token=secret`)).status).toBe(200);
    expect((await notify({})).body).toEqual({ recorded: false });
    expect((await notify({ type: 'update_status', code: 'S-unknown', status: '4' })).body).toEqual({ recorded: false });
  });

  it('believes SuperAI and not the caller, writes each report once and moves the order', async () => {
    goLive();
    const id = await addOrder();
    const { trackingNumber: code } = (await book(id)).shipments[0]!;
    await sequelize.query('TRUNCATE outbox.messages');
    reportAs('4');
    for (let turn = 0; turn < 2; turn++)
      expect((await notify({ type: 'update_status', code, status: '12', weight: 50_000 })).body).toEqual({
        recorded: true,
      });
    expect(await orderOf(id)).toMatchObject({ status: 'SHIPPED' });
    expect(await events()).toEqual([
      'shipping.ParcelHeavier.v1',
      'orders.OrderShipped.v1',
      'shipping.ShipmentMoved.v1',
    ]);

    reportAs('12', '2027-01-03T09:00:00+07:00');
    await notify({ type: 'update_status', code, status: '12' });
    expect(await orderOf(id)).toMatchObject({ status: 'DELIVERED' });
    // A late report changes nothing any more.
    reportAs('11', '2027-01-04T09:00:00+07:00');
    await notify({ type: 'update_status', code, status: '11' });
    const [shipment] = (await call('get', `admin/orders/${id}/shipments`)).shipments;
    expect(shipment).toMatchObject({ status: 'DELIVERED' });
    expect(shipment!.history.map(({ status, isApplied }) => [status, isApplied])).toEqual([
      ['OUT_FOR_DELIVERY', false],
      ['DELIVERED', true],
      ['PICKED_UP', true],
      ['AWAITING_PICKUP', true],
    ]);
  });

  it('asks the carrier at most once a minute, whoever asks', async () => {
    goLive();
    const id = await addOrder();
    const { trackingNumber } = (await book(id)).shipments[0]!;
    reportAs('3');
    await call('post', `orders/${id}/shipments/refresh`, { actor: customer });
    await call('post', `admin/orders/${id}/shipments/refresh`, { actor: staff });
    await shipping.syncShipments();
    expect(callsTo('/orders/info').filter(({ path }) => path.includes(`code=${trackingNumber}&`))).toHaveLength(1);
  });

  it('delivers an order of two parcels with the second one', async () => {
    const id = await addOrder({ quantity: 7 });
    const count = (await book(id)).plan!.plan.parcels.length;
    for (let parcelIndex = 2; parcelIndex <= count; parcelIndex++) await book(id, { parcelIndex });
    const { shipments } = await call('get', `admin/orders/${id}/shipments`);
    for (const [index, shipment] of shipments.entries()) {
      const path = `admin/orders/${id}/shipments/${shipment.id}/status`;
      await call('post', path, { body: { status: 'DELIVERED' }, status: 409 });
      await call('post', path, { body: { status: 'PICKED_UP' } });
      await call('post', path, { body: { status: 'DELIVERY_FAILED' }, status: 400 });
      await call('post', path, { body: { status: 'DELIVERED' } });
      expect(await orderOf(id)).toMatchObject({ status: index === shipments.length - 1 ? 'DELIVERED' : 'SHIPPED' });
    }
  });
});

describe('a parcel that is left behind', () => {
  const move = (id: number, shipmentId: number, status: string) =>
    call('post', `admin/orders/${id}/shipments/${shipmentId}/status`, { body: { status } });
  /** The first of two parcels is with its customer, the second has no waybill. */
  const halfDelivered = async () => {
    const id = await addOrder({ quantity: 4, prepaid_vnd: 200_001 });
    const [first] = (await book(id)).shipments;
    expect(first!.parcelCount).toBe(2);
    await move(id, first!.id, 'PICKED_UP');
    await move(id, first!.id, 'DELIVERED');
    return { id, first: first! };
  };

  it('keeps its order on the way and still gets a waybill, which collects the rest', async () => {
    const { id, first } = await halfDelivered();
    expect(await orderOf(id)).toMatchObject({ status: 'SHIPPED' });
    expect(await book(id, {}, { status: 409 })).toMatchObject({ reason: 'PREPAYMENT_REQUIRED' });

    const [second] = (await book(id, { parcelIndex: 2 })).shipments;
    expect(second).toMatchObject({ parcelIndex: 2, status: 'AWAITING_PICKUP' });
    expect(first.codAmountVnd + second!.codAmountVnd).toBe(799_999);
    expect(await book(id, { parcelIndex: 2 }, { status: 409 })).toMatchObject({ reason: 'PREPAYMENT_REQUIRED' });

    await move(id, second!.id, 'PICKED_UP');
    expect(await orderOf(id)).toMatchObject({ status: 'SHIPPED' });
    await move(id, second!.id, 'DELIVERED');
    expect(await orderOf(id)).toMatchObject({ status: 'DELIVERED' });
    expect((await events()).filter((topic) => topic === 'orders.OrderDelivered.v1')).toHaveLength(1);
  });

  it('gets one waybill of two people who ask, and another after a cancelled one', async () => {
    const { id } = await halfDelivered();
    const answers = await Promise.all(
      [1, 2].map((index) =>
        request(app.getHttpServer())
          .post(`/api/v1/admin/orders/${id}/shipments`)
          .set(signedInAs(staff))
          .send({ requestKey: `second-${id}-${index}`, parcelIndex: 2 }),
      ),
    );
    expect(answers.map(({ status }) => status).toSorted()).toEqual([200, 409]);
    const { shipments } = await call('get', `admin/orders/${id}/shipments`);
    const second = shipments.find(({ parcelIndex }) => parcelIndex === 2)!;
    await call('post', `admin/orders/${id}/shipments/${second.id}/cancel`, { body: { reason: 'Nhầm hãng' } });
    expect((await book(id, { parcelIndex: 2 })).shipments).toHaveLength(3);
  });

  it('is booked by staff, never by the minute job', async () => {
    const { id } = await halfDelivered();
    await call('put', 'admin/shipping/origin', { body: { ...origin, autoCreate: true } });
    await shipping.bookReadyOrders();
    await call('put', 'admin/shipping/origin', { body: origin });
    expect((await call('get', `admin/orders/${id}/shipments`)).shipments).toHaveLength(1);
  });
});

describe('the packing plan', () => {
  const replan = (id: number, body: object, options: ICall = {}) =>
    call('post', `admin/orders/${id}/package-plan`, { actor: staff, ...options, body });

  it('changes by version, keeps what the customer paid and is locked by a waybill', async () => {
    const id = await addOrder({ shipping_fee_vnd: 40_000 });
    const changed = await replan(id, { expectedVersion: 1, note: 'Đóng lại' });
    expect(changed.plan).toMatchObject({ version: 2, note: 'Đóng lại', createdByUserId: staff.userId });
    expect(await replan(id, { expectedVersion: 1 }, { status: 409 })).toMatchObject({ reason: 'PLAN_CHANGED' });
    expect(await replan(id, { expectedVersion: 2, alternative: 9 }, { status: 400 })).toMatchObject({
      reason: 'PLAN_UNKNOWN',
    });
    await book(id);
    expect(await replan(id, { expectedVersion: 2 }, { status: 409 })).toMatchObject({ reason: 'PLAN_IN_USE' });
  });
});

describe('the minute job', () => {
  it('books each parcel of a confirmed and paid order once, when the admin wants it', async () => {
    const confirmed = await addOrder({ confirmed_at: new Date() });
    const unconfirmed = await addOrder();
    const shipmentsOf = async (id: number) => (await call('get', `admin/orders/${id}/shipments`)).shipments;
    await shipping.bookReadyOrders();
    expect(await shipmentsOf(confirmed)).toEqual([]);

    await call('put', 'admin/shipping/origin', { body: { ...origin, autoCreate: true } });
    await shipping.bookReadyOrders();
    const [shipment] = await shipmentsOf(confirmed);
    expect(shipment).toMatchObject({ createdByUserId: null, status: 'AWAITING_PICKUP' });
    expect(await shipmentsOf(unconfirmed)).toEqual([]);

    // Staff took the waybill back for a reason.
    await call('post', `admin/orders/${confirmed}/shipments/${shipment!.id}/cancel`, { body: { reason: 'Chờ khách' } });
    await shipping.bookReadyOrders();
    expect(await shipmentsOf(confirmed)).toMatchObject([{ status: 'CANCELLED' }]);
  });
});
