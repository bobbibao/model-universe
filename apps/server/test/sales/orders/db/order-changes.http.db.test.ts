import type { INestApplication } from '@nestjs/common';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import type { App } from 'supertest/types.js';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { WAYBILLS } from '#modules/sales/orders/application/ports/waybills.interface.js';
import type { IAdminOrderView, IOwnOrderView } from '#modules/sales/orders/application/queries/order.view.js';
import { OrdersFacade } from '#modules/sales/orders/index.js';
import type { IActor } from '#platform/auth/actor.interface.js';
import { FakeWaybills } from '#test/fakes/fake-waybills.js';
import { addOrder as addOrderRow, addWaybill } from '#test/fakes/order-rows.js';
import { addProduct } from '#test/fakes/product-rows.js';
import { signedInAs } from '#test/support/fake-actor.resolver.js';
import { startApi } from '#test/support/test-apps.js';

const HOUR_MS = 3_600_000;
const customer: IActor = { userId: 1, role: 'USER' };
const stranger: IActor = { userId: 2, role: 'USER' };
const staff: IActor = { userId: 8, role: 'STAFF' };
const admin: IActor = { userId: 9, role: 'ADMIN' };

let app: INestApplication<App>;
let sequelize: Sequelize;
let facade: OrdersFacade;
let waybills: FakeWaybills;
let productId: number;
beforeAll(async () => {
  app = await startApi({
    override: (builder) =>
      builder
        .overrideProvider(WAYBILLS)
        .useFactory({ inject: [Sequelize], factory: (database: Sequelize) => new FakeWaybills(database) }),
  });
  sequelize = app.get(Sequelize);
  facade = app.get(OrdersFacade);
  waybills = app.get<FakeWaybills>(WAYBILLS);
  await sequelize.query(`INSERT INTO identity."user"
      (id, email, password_hash, first_name, last_name, created_at, updated_at)
    SELECT id, id || '@test.example', '-', 'Test', 'User', now(), now() FROM unnest(ARRAY[1, 2, 8, 9]) id`);
});
afterAll(() => app.close());
beforeEach(async () => {
  waybills.isDown = false;
  waybills.cancelled.length = 0;
  await sequelize.query('TRUNCATE outbox.messages');
  // Three of five are left: each order took one.
  productId = await addProduct(sequelize, { stock: 3, sold: 2 });
});

const addOrder = async (columns: Readonly<Record<string, unknown>> = {}) =>
  (await addOrderRow(sequelize, [productId], columns)).id;
const paid = { prepaid_vnd: 200_000 };
const select = <T extends object>(query: string) => sequelize.query<T>(query, { type: QueryTypes.SELECT });
const product = async () =>
  (await select<object>(`SELECT stock, sold FROM products.product WHERE id = ${productId}`))[0];
const events = async () =>
  (await select<{ topic: string; payload: object }>('SELECT topic, payload FROM outbox.messages ORDER BY seq')).map(
    ({ topic, payload }) => ({ type: topic.replace(/^orders\.|\.v1$/g, ''), ...payload }),
  );
const send = (method: 'get' | 'put' | 'post', path: string, actor: IActor | null, body: object = {}) => {
  const sent = request(app.getHttpServer())[method](`/api/v1/${path}`);
  if (actor) sent.set(signedInAs(actor));
  return method === 'get' ? sent : sent.send(body);
};
type Answer = Partial<IAdminOrderView & Pick<IOwnOrderView, 'delivery'>> & { readonly reason?: string };
const answerOf = async (sent: ReturnType<typeof send>) => (await sent).body as Answer;
const cancelOwn = (id: number, actor: IActor = customer, reason = 'changed_mind') =>
  send('put', `orders/${id}/cancel`, actor, { reason });
const cancel = (id: number, actor: IActor = admin) =>
  send('put', `admin/orders/${id}/status`, actor, { status: 'CANCELLED', reason: 'out_of_stock' });

describe('access', () => {
  it('is refused to guests, and to customers on the admin routes', async () => {
    const id = await addOrder();
    const adminRoutes = [
      ['get', `admin/orders/${id}`],
      ['put', `admin/orders/${id}/status`],
      ['post', 'admin/orders/confirm'],
      ['post', `admin/orders/${id}/cancel-request/reject`],
    ] as const;
    for (const [method, path] of [...adminRoutes, ['get', `orders/${id}`], ['put', `orders/${id}/cancel`]] as const)
      expect((await send(method, path, null)).status).toBe(401);
    for (const [method, path] of adminRoutes) expect((await send(method, path, customer)).status).toBe(403);
  });

  it('lets staff read and move orders, but never cancel or answer a request', async () => {
    const id = await addOrder(paid);
    expect((await send('get', `admin/orders/${id}`, staff)).status).toBe(200);
    expect((await cancel(id, staff)).status).toBe(403);
    const note = 'Hàng đã đóng gói xong';
    expect((await send('post', `admin/orders/${id}/cancel-request/reject`, staff, { note })).status).toBe(403);
    expect((await send('put', `admin/orders/${id}/status`, staff, { status: 'SHIPPED' })).status).toBe(200);
  });

  it('answers "not found" for the order of somebody else before anything about it', async () => {
    const id = await addOrder({ status: 'SHIPPED' });
    expect((await send('get', `orders/${id}`, stranger)).status).toBe(404);
    expect((await cancelOwn(id, stranger, 'no such reason')).status).toBe(404);
    expect((await cancelOwn(999_999)).status).toBe(404);
    expect((await cancel(999_999)).status).toBe(404);
  });
});

describe('an order', () => {
  it('shows its customer everything but staff and profit', async () => {
    const carrier = { carrierName: 'GHN', estimatedDelivery: 'Khoảng 2 - 3 ngày', feeVnd: 30_000 };
    const quote = { feeVnd: 30_000, carrier, options: [carrier], plan: { parcels: [{}, {}] } };
    const id = await addOrder({
      ...paid,
      handover_code: '123456',
      confirmed_at: new Date(),
      confirmed_by_user_id: 9,
      benefit_snapshot: JSON.stringify({ voucher: { code: 'TET' }, profitVnd: 9, minimumProfitVnd: 8, internal: {} }),
      shipping_quote: JSON.stringify(quote),
    });
    const own = await answerOf(send('get', `orders/${id}`, customer));
    expect(own).toMatchObject({
      id,
      userId: 1,
      totalVnd: 1_000_000,
      prepaidVnd: 200_000,
      handoverCode: '123456',
      benefitSnapshot: { voucher: { code: 'TET' } },
      items: [{ productId, unitPriceVnd: 1_000_000, quantity: 1 }],
    });
    // Who brings it and when, without what the other carriers would take.
    expect(own.delivery).toEqual({ carrierName: 'GHN', estimatedDelivery: 'Khoảng 2 - 3 ngày', parcelCount: 2 });
    expect(own.benefitSnapshot).toEqual({ voucher: { code: 'TET' } });
    for (const name of ['confirmedByUserId', 'createdByUserId', 'shippingQuote']) expect(own).not.toHaveProperty(name);
    const { body: full } = await send('get', `admin/orders/${id}`, staff);
    expect(full).toMatchObject({
      confirmedByUserId: 9,
      shippingQuote: quote,
      benefitSnapshot: { profitVnd: 9 },
    });
  });
});

describe('a customer who cancels', () => {
  it('gets it at once while nothing was paid: stock back once, event once', async () => {
    const id = await addOrder({ handover_code: '123456' });
    const { body } = await cancelOwn(id).expect(200);
    expect(body).toMatchObject({
      status: 'CANCELLED',
      cancelReason: 'changed_mind',
      cancelledBy: 'customer',
      cancelRequest: null,
      handoverCode: null,
    });
    expect((await cancelOwn(id)).body).toMatchObject({ code: 'conflict', reason: 'ORDER_NOT_CANCELLABLE' });
    expect(await product()).toEqual({ stock: 4, sold: 1 });
    expect(await events()).toEqual([
      { type: 'OrderCancelled', orderId: id, reason: 'changed_mind', cancelledBy: 'customer' },
    ]);
  });

  it('gives the stock back once when they press twice at the same moment', async () => {
    const id = await addOrder();
    const statuses = (await Promise.all([cancelOwn(id), cancelOwn(id), cancel(id)])).map(({ status }) => status);
    expect(statuses.filter((status) => status === 200)).toHaveLength(1);
    expect(await product()).toEqual({ stock: 4, sold: 1 });
    expect(await events()).toHaveLength(1);
  });

  it.each([
    ['money arrived', paid, false],
    ['a waybill exists', {}, true],
  ])('asks the shop when %s', async (_, columns, hasWaybill) => {
    const id = await addOrder(columns);
    if (hasWaybill) await addWaybill(sequelize, id);
    const { body } = await cancelOwn(id).expect(200);
    expect(body).toMatchObject({ status: 'PROCESSING', cancelRequest: { status: 'PENDING', reason: 'changed_mind' } });
    expect((await answerOf(cancelOwn(id))).reason).toBe('CANCEL_REQUEST_PENDING');
    expect(await product()).toEqual({ stock: 3, sold: 2 });
    expect(await events()).toEqual([{ type: 'OrderCancellationRequested', orderId: id }]);
  });

  it('is refused once the carrier has the parcel, and without a reason', async () => {
    const id = await addOrder();
    expect((await cancelOwn(id, customer, 'because')).body).toMatchObject({
      code: 'invalid_request',
      reason: 'CANCEL_REASON_REQUIRED',
    });
    await addWaybill(sequelize, id, 'IN_TRANSIT');
    expect((await answerOf(cancelOwn(id))).reason).toBe('ORDER_IN_TRANSIT');
    expect(await events()).toEqual([]);
  });
});

describe('the shop', () => {
  it('confirms orders one by one and says which not', async () => {
    const [ready, unpaid] = [await addOrder(paid), await addOrder()];
    const confirm = () => send('post', 'admin/orders/confirm', staff, { orderIds: [unpaid, ready, ready, 999_999] });
    const answer = {
      confirmed: [ready],
      refused: [
        { id: unpaid, reason: 'PREPAYMENT_REQUIRED' },
        { id: 999_999, reason: 'NOT_FOUND' },
      ],
    };
    expect((await confirm()).body).toEqual(answer);
    expect((await confirm()).body).toEqual(answer);
    expect(await events()).toEqual([{ type: 'OrderConfirmed', orderId: ready }]);
    expect((await send('post', 'admin/orders/confirm', staff, { orderIds: [] })).status).toBe(400);
  });

  it('ships and delivers an order without a delivery workflow', async () => {
    const id = await addOrder({ payment_plan: null, upfront_due_vnd: 0, requires_collection_confirmation: false });
    const move = (status: string) => send('put', `admin/orders/${id}/status`, staff, { status });
    expect((await move('DELIVERED')).status).toBe(400);
    await move('SHIPPED').expect(200);
    expect((await move('DELIVERED')).body).toMatchObject({ status: 'DELIVERED', paymentStatus: 'PAID' });
    expect((await move('DELIVERED')).status).toBe(400);
    expect(await events()).toEqual([
      { type: 'OrderShipped', orderId: id },
      { type: 'OrderDelivered', orderId: id },
      { type: 'OrderCompleted', orderId: id, customerUserId: 1 },
    ]);
  });

  it.each([
    [30_000, 30_000],
    [80_000, 50_000],
    [200_000, 100_000],
    [500_000, 250_000],
  ])('keeps the agreed fee on a customer cancellation with a COD deposit of %i', async (prepaid, fee) => {
    const id = await addOrder({ prepaid_vnd: prepaid, upfront_due_vnd: prepaid, fulfillment_method: 'COURIER_COD' });
    await cancelOwn(id).expect(200);
    const accept = () =>
      send('put', `admin/orders/${id}/status`, admin, { status: 'CANCELLED', reason: 'customer_request' });
    await accept().expect(200);
    await accept().expect(400);
    for (const [path, actor] of [
      [`orders/${id}`, customer],
      [`admin/orders/${id}`, admin],
    ] as const) {
      const response = await send('get', path, actor).expect(200);
      expect(response.body).toMatchObject({ cancellationFeeVnd: fee, refundableVnd: prepaid - fee });
    }
  });

  it('accepts a request by cancelling: the carrier first, then the stock', async () => {
    const id = await addOrder({ ...paid, fulfillment_method: 'COURIER_COD' });
    await addWaybill(sequelize, id);
    await cancelOwn(id).expect(200);
    const { body } = await cancel(id).expect(200);
    expect(body).toMatchObject({
      status: 'CANCELLED',
      cancelledBy: 'staff',
      cancellationFeeVnd: 0,
      cancelRequest: { status: 'APPROVED', decidedByUserId: 9 },
    });
    expect(waybills.cancelled).toEqual([{ orderId: id, reason: 'Shop huỷ đơn' }]);
    expect(await product()).toEqual({ stock: 4, sold: 1 });
  });

  it('changes nothing when the carrier does not answer or has the parcel', async () => {
    const [waiting, gone] = [await addOrder(), await addOrder()];
    await addWaybill(sequelize, waiting);
    await addWaybill(sequelize, gone, 'PICKED_UP');
    waybills.isDown = true;
    expect((await cancel(waiting)).status).toBe(500);
    expect((await answerOf(cancel(gone))).reason).toBe('ORDER_IN_TRANSIT');
    expect(await product()).toEqual({ stock: 3, sold: 2 });
    // Only the failure itself is told, for the log of incidents, which is written after the answer.
    await vi.waitFor(async () => {
      expect(await events()).toMatchObject([
        { type: 'audit.IncidentReported', message: 'The carrier does not answer.' },
      ]);
    });
  });

  it('does not trouble the carrier for an order that cannot be cancelled', async () => {
    const id = await addOrder({ status: 'SHIPPED' });
    await addWaybill(sequelize, id);
    expect((await answerOf(cancel(id))).reason).toBe('STATUS_NOT_ALLOWED');
    expect(waybills.cancelled).toEqual([]);
  });

  it('turns a request down with a reason the customer reads', async () => {
    const id = await addOrder(paid);
    await cancelOwn(id).expect(200);
    const reject = (note: string) => send('post', `admin/orders/${id}/cancel-request/reject`, admin, { note });
    expect((await answerOf(reject('Không'))).reason).toBe('CANCEL_REASON_REQUIRED');
    const note = 'Hàng đã đóng gói xong';
    expect((await answerOf(reject(note))).cancelRequest).toMatchObject({ status: 'REJECTED', decisionNote: note });
    expect((await reject(note)).status).toBe(409);
    const own = await answerOf(send('get', `orders/${id}`, customer));
    expect(own.cancelRequest).toMatchObject({ decisionNote: note });
    expect(own.cancelRequest).not.toHaveProperty('decidedByUserId');
    expect((await events()).at(-1)).toEqual({ type: 'OrderCancellationRejected', orderId: id, note });
  });
});

describe('the minute job', () => {
  const past = new Date(Date.now() - HOUR_MS);
  const statusOf = async (id: number) => {
    const order = await facade.find(id);
    return [order?.status, order?.cancellation?.reason, order?.cancellation?.by];
  };

  it('cancels only unpaid orders past their deadline', async () => {
    const overdue = await addOrder({ payment_due_at: past });
    const old = await addOrder({ created_at: new Date(Date.now() - 25 * HOUR_MS) });
    const kept = [
      await addOrder(),
      await addOrder({ ...paid, payment_due_at: past }),
      await addOrder({ payment_due_at: past, payment_plan: null }),
      await addOrder({ payment_due_at: new Date(Date.now() + HOUR_MS), created_at: new Date(0) }),
    ];
    const pickedUp = await addOrder({ payment_due_at: past });
    await addWaybill(sequelize, pickedUp, 'PICKED_UP');
    await facade.cancelOverdue();
    await facade.cancelOverdue();
    for (const id of [overdue, old]) expect(await statusOf(id)).toEqual(['CANCELLED', 'payment_timeout', 'system']);
    for (const id of [...kept, pickedUp]) expect((await statusOf(id))[0]).toBe('PROCESSING');
    expect(await product()).toEqual({ stock: 5, sold: 0 });
  });

  it('accepts a request nobody answered for 24 hours, unless money was paid', async () => {
    const asked = (hoursAgo: number) => ({
      payment_plan: null,
      cancel_request: JSON.stringify({
        reason: 'wrong_item',
        note: null,
        requestedAt: new Date(Date.now() - hoursAgo * HOUR_MS).toISOString(),
        status: 'PENDING',
      }),
    });
    const forgotten = await addOrder(asked(25));
    await addWaybill(sequelize, forgotten);
    const kept = [await addOrder(asked(23)), await addOrder({ ...asked(25), ...paid })];
    await facade.cancelOverdue();
    expect(await statusOf(forgotten)).toEqual(['CANCELLED', 'customer_request', 'system']);
    expect((await facade.find(forgotten))?.cancelRequest).toMatchObject({ status: 'APPROVED', decidedByUserId: null });
    expect(waybills.cancelled).toHaveLength(1);
    for (const id of kept) expect((await statusOf(id))[0]).toBe('PROCESSING');
  });
});
