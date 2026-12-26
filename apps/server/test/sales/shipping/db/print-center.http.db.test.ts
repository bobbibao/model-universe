import type { INestApplication } from '@nestjs/common';
import { Sequelize } from 'sequelize-typescript';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { SHIPPING_OPTIONS } from '#modules/sales/shipping/application/settings/ports/shipping-options.interface.js';
import type { IPrintQueue } from '#modules/sales/shipping/application/labels/queries/get-print-queue/get-print-queue.query.js';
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
import { accepted, SuperAiServer } from '#test/fakes/superai.server.js';
import { signedInAs } from '#test/support/fake-actor.resolver.js';
import { startApi } from '#test/support/test-apps.js';

const customer: IActor = { userId: 1, role: 'USER' };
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
};

const waybillOf = async (orderId: number) => (await book(orderId)).shipments[0]!.id;
const queue = (query = '') => call<IPrintQueue>('get', `admin/shipping/print-queue${query}`, { actor: staff });
const print = <T = { id: number }>(shipmentIds: number[], options: ICall & { size?: string } = {}) =>
  call<T>('post', 'admin/shipping/print-batches', {
    actor: staff,
    status: 201,
    ...options,
    body: { shipmentIds, size: options.size },
  });
const file = async (path: string) => {
  const response = await request(app.getHttpServer())
    .get(`/api/v1/admin/shipping/${path}`)
    .set(signedInAs(staff))
    .buffer(true)
    .parse((answer, done) => {
      const chunks: Buffer[] = [];
      answer
        .on('data', (chunk: Buffer) => chunks.push(chunk))
        .on('end', () => {
          done(null, Buffer.concat(chunks));
        });
    });
  expect(response.status).toBe(200);
  return { headers: response.headers, body: response.body as Buffer };
};

it('is for staff only', async () => {
  const path = 'admin/shipping/print-queue';
  await call('get', path, { actor: customer, status: 403 });
  await print([1], { actor: customer, status: 403 });
});

describe('the queue', () => {
  it('lists paid orders without a waybill, then their labels until they are printed', async () => {
    const id = await addOrder({ confirmed_at: null });
    const [unpaid, asked] = [
      await addOrder({ prepaid_vnd: 0 }),
      await addOrder({ cancel_request: JSON.stringify({ status: 'PENDING', reason: 'x', requestedAt: new Date() }) }),
    ];
    const waiting = (await queue()).ordersWithoutWaybill;
    expect(waiting).toContainEqual({
      orderId: id,
      orderCode: `MU${id}`,
      isPlanned: false,
      isOnItsWay: false,
      missingParcels: 1,
      recipientName: expect.any(String),
      address: '12 Kim Mã, Phường Kim Mã, Quận Ba Đình, Thành phố Hà Nội',
    });
    expect(waiting.filter(({ orderId }) => orderId === unpaid || orderId === asked)).toEqual([]);

    const shipmentId = await waybillOf(id);
    const booked = await queue();
    expect(booked.ordersWithoutWaybill.map(({ orderId }) => orderId)).not.toContain(id);
    expect(booked.labels.find(({ orderId }) => orderId === id)).toMatchObject({
      shipmentId,
      mode: 'simulate',
      carrierCode: expect.stringMatching(/^SIM/),
      codAmountVnd: 800_000,
      items: [{ name: 'RX-78-2', quantity: 1 }],
      printedAt: null,
      printCount: 0,
    });

    await print([shipmentId]);
    const idsOf = ({ labels }: IPrintQueue) => labels.map((label) => label.shipmentId);
    expect(idsOf(await queue())).not.toContain(shipmentId);
    expect(idsOf(await queue('?state=printed'))).toContain(shipmentId);
    expect(idsOf(await queue('?state=all&day=2020-01-01'))).toEqual([]);
  });

  it('counts the parcels that still need a waybill', async () => {
    const id = await addOrder({ quantity: 4 });
    const { shipments } = await book(id);
    const { parcelCount } = shipments[0]!;
    expect(parcelCount).toBeGreaterThan(1);
    const order = (await queue()).ordersWithoutWaybill.find(({ orderId }) => orderId === id);
    expect(order).toMatchObject({ isPlanned: true, isOnItsWay: false, missingParcels: parcelCount - 1 });

    // The first parcel left without the others: they are not forgotten.
    const path = `admin/orders/${id}/shipments/${shipments[0]!.id}/status`;
    await call('post', path, { body: { status: 'PICKED_UP' } });
    const rest = (await queue()).ordersWithoutWaybill.filter(({ orderId }) => orderId === id);
    expect(rest).toMatchObject([{ isPlanned: true, isOnItsWay: true, missingParcels: parcelCount - 1 }]);
    for (let parcelIndex = 2; parcelIndex <= parcelCount; parcelIndex++) await book(id, { parcelIndex });
    expect((await queue()).ordersWithoutWaybill.map(({ orderId }) => orderId)).not.toContain(id);
  });
});

describe('a batch', () => {
  it('notes who printed what, and what was printed again', async () => {
    const shipmentId = await waybillOf(await addOrder());
    expect(await print([shipmentId, shipmentId], { size: '100x150' })).toMatchObject({
      labelCount: 1,
      reprintCount: 0,
      size: '100x150',
    });
    const { id } = await print([shipmentId], { size: 'A4' });
    const [latest] = await call<object[]>('get', 'admin/shipping/print-batches', { actor: staff });
    expect(latest).toMatchObject({ id, size: 'A4', labelCount: 1, reprintCount: 1, createdBy: expect.any(String) });
    const { labels } = await queue('?state=printed');
    expect(labels.find((label) => label.shipmentId === shipmentId)).toMatchObject({ printCount: 2 });
  });

  it('is refused as a whole when one parcel has left the shop or does not exist', async () => {
    const [gone, here] = [await waybillOf(await addOrder()), await addOrder()];
    const waiting = await waybillOf(here);
    const { labels } = await queue();
    const { orderId } = labels.find(({ shipmentId }) => shipmentId === gone)!;
    await call('post', `admin/orders/${orderId}/shipments/${gone}/status`, { body: { status: 'PICKED_UP' } });
    expect(await print<Answer>([waiting, gone], { status: 409 })).toMatchObject({ reason: 'LABEL_NOT_PRINTABLE' });
    await print([waiting, 999_999], { status: 404 });
    expect((await queue()).labels.map(({ shipmentId }) => shipmentId)).toContain(waiting);
  });

  it('has a PDF and a list for a spreadsheet, in which nothing a customer wrote runs', async () => {
    const id = await addOrder({ note: '=1+1' });
    const batch = await print([await waybillOf(id)]);
    const pdf = await file(`print-batches/${batch.id}/labels.pdf`);
    expect(pdf.headers).toMatchObject({
      'content-type': 'application/pdf',
      'cache-control': 'no-store',
      'content-disposition': `inline; filename="nhan-giao-hang-dot-${batch.id}.pdf"`,
    });
    expect(pdf.body.subarray(0, 4).toString()).toBe('%PDF');

    const { headers, body } = await file(`print-batches/${batch.id}/orders.csv`);
    expect(headers['content-type']).toBe('text/csv; charset=utf-8');
    const [title, row] = body.toString().split('\r\n');
    expect(title).toMatch(/^\uFEFF"Mã đơn","Kiện","Thùng","Đơn vị vận chuyển","Mã vận đơn"/);
    expect(row).toContain(`"MU${id}","Kiện 1/1"`);
    expect(row).toContain('Phường Kim Mã');
    expect(row).toMatch(/"800000","RX-78-2 x1","'=1\+1"$/);
    await call('get', 'admin/shipping/print-batches/999999/labels.pdf', { status: 404 });
  });
});

it('finds the labels of the carriers for real waybills only', async () => {
  const simulated = await waybillOf(await addOrder());
  const none = { url: null, count: 0 };
  expect(await call('get', `admin/shipping/shipments/${simulated}/carrier-label`, { actor: staff })).toEqual(none);
  goLive();
  server.answers.set('POST /orders/token', () => accepted({ token: 'label-1' }));
  const real = await waybillOf(await addOrder());
  const { id } = await print([simulated, real]);
  const url = `${server.baseUrl}/v1/platform/orders/label?token=label-1&size=S10`;
  const path = `admin/shipping/print-batches/${id}/carrier-labels`;
  expect(await call('get', path, { actor: staff })).toEqual({ url, count: 1 });
  await call('get', 'admin/shipping/shipments/999999/carrier-label', { status: 404 });
});
