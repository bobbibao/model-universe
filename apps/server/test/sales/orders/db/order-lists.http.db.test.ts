import type { INestApplication } from '@nestjs/common';
import { Sequelize } from 'sequelize-typescript';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { OrderCounts } from '#modules/sales/orders/application/queries/count-own-orders/count-own-orders.query.js';
import type {
  IAdminOrderDetailView,
  IAdminOrderRowView,
  IOwnOrderView,
} from '#modules/sales/orders/application/queries/order.view.js';
import { OrdersFacade } from '#modules/sales/orders/index.js';
import { OrderPurchaseSource } from '#modules/sales/orders/application/services/order.purchase-source.js';
import type { IActor } from '#platform/auth/actor.interface.js';
import { addOrder } from '#test/fakes/order-rows.js';
import { addProduct } from '#test/fakes/product-rows.js';
import { signedInAs } from '#test/support/fake-actor.resolver.js';
import { startApi } from '#test/support/test-apps.js';

const customer: IActor = { userId: 1, role: 'USER' };
const staff: IActor = { userId: 8, role: 'STAFF' };
const placedAt = new Date('2026-12-01T03:00:00Z');
const cancelRequest = JSON.stringify({ reason: 'other', note: null, requestedAt: placedAt, status: 'PENDING' });

let app: INestApplication<App>;
let sequelize: Sequelize;
/** By what they show; all but `stranger` and `counter` belong to customer 1. */
let ids: Record<
  'unpaid' | 'paid' | 'asked' | 'shipped' | 'delivered' | 'owed' | 'repaid' | 'stranger' | 'counter',
  number
>;

beforeAll(async () => {
  app = await startApi();
  sequelize = app.get(Sequelize);
  await sequelize.query(`INSERT INTO identity."user"
      (id, email, password_hash, first_name, last_name, created_at, updated_at)
    VALUES (1, 'lan@test.example', '-', 'Lan', 'Trần', now(), now()),
           (2, 'binh_100%@test.example', '-', 'Bình', 'Lê', now(), now()),
           (8, 'staff@test.example', '-', 'Staff', 'One', now(), now())`);
  const productId = await addProduct(sequelize, {});
  // The same moment for all: only the id keeps them in one order.
  const add = async (columns: object) =>
    (await addOrder(sequelize, [productId], { created_at: placedAt, ...columns })).id;
  const cancelled = { status: 'CANCELLED', prepaid_vnd: 200_000 };
  ids = {
    unpaid: await add({}),
    paid: await add({ prepaid_vnd: 200_000 }),
    asked: await add({ prepaid_vnd: 200_000, cancel_request: cancelRequest }),
    shipped: await add({ status: 'SHIPPED', prepaid_vnd: 200_000 }),
    delivered: await add({ status: 'DELIVERED', payment_status: 'PAID', prepaid_vnd: 200_000 }),
    owed: await add(cancelled),
    repaid: await add(cancelled),
    stranger: await add({ user_id: 2, recipient_name: 'Đặng Thị Hoà', phone: '0912345678' }),
    counter: await add({ user_id: null, sales_channel: 'COUNTER', status: 'DELIVERED', payment_status: 'PAID' }),
  };
  await sequelize.query(
    `INSERT INTO payments.order_prepayment
       (order_id, kind, amount_vnd, external_reference, actor_user_id, reason, created_at)
     VALUES (:paid, 'receipt', 200000, 'FT-1', 8, 'Seen in the bank app', now()),
            (:repaid, 'refund', 200000, 'FT-2', 8, 'Sent back', now())`,
    { replacements: ids },
  );
  await sequelize.query(
    `INSERT INTO refunds.money_operation
       (purpose, entity_id, amount_vnd, status, request_key, request_digest, requested_by_user_id, details, completed_at,
        version, created_at, updated_at)
     VALUES ('purchase_refund', :repaid, 200000, 'completed', 'refund-key-1', 'digest', 1,
             '{"reason":"-","accountNumber":"123456789","accountName":"TRAN LAN","bankName":"Test","history":[]}', now(),
             1, now(), now()),
            ('purchase_refund', :owed, 50000, 'requested', 'refund-key-2', 'digest', 1,
             '{"reason":"-","accountNumber":"123456789","accountName":"TRAN LAN","bankName":"Test","history":[]}', NULL,
             1, now(), now())`,
    { replacements: ids },
  );
});
afterAll(() => app.close());

const get = async <T>(path: string, actor: IActor, status = 200): Promise<T> =>
  (await request(app.getHttpServer()).get(`/api/v1/${path}`).set(signedInAs(actor)).expect(status)).body as T;
interface IList<T> {
  readonly items: T[];
  readonly total: number;
}
const listOwn = async (query = '') => (await get<IList<IOwnOrderView>>(`orders?${query}`, customer)).items;
const search = async (query: string) =>
  (await get<IList<IAdminOrderRowView>>(`admin/orders?perPage=100&${query}`, staff)).items.map(({ id }) => id);

describe('my orders', () => {
  it('are only mine, the latest first, and no order is on two pages', async () => {
    const mine = [ids.repaid, ids.owed, ids.delivered, ids.shipped, ids.asked, ids.paid, ids.unpaid];
    expect((await listOwn()).map(({ id }) => id)).toEqual(mine);
    const pages = await Promise.all([1, 2, 3, 4].map((page) => listOwn(`perPage=2&page=${page}`)));
    expect(pages.flat().map(({ id }) => id)).toEqual(mine);
  });

  it.each([
    ['to_pay', ['unpaid']],
    ['to_ship', ['asked', 'paid']],
    ['shipping', ['shipped']],
    ['returns', ['repaid', 'owed', 'asked']],
  ] as const)('are in the tab %s', async (tab, expected) => {
    expect((await listOwn(`tab=${tab}`)).map(({ id }) => id)).toEqual(expected.map((name) => ids[name]));
  });

  it('are counted by tab; a refund that arrived is no longer open', async () => {
    const counts: OrderCounts = { all: 7, to_pay: 1, to_ship: 2, shipping: 1, returns: 2 };
    expect(await get('orders/summary', customer)).toEqual(counts);
  });

  it('show what was paid and paid back, without names, references and the receiving account', async () => {
    const paid = await get<IOwnOrderView>(`orders/${ids.paid}`, customer);
    expect(paid.transfers).toEqual([
      {
        id: expect.any(Number) as number,
        kind: 'receipt',
        amountVnd: 200_000,
        createdAt: expect.any(String) as string,
      },
    ]);
    expect(paid.refunds).toEqual([]);
    expect(paid.outstandingVnd).toBe(paid.totalVnd - 200_000);
    expect(paid.refundableVnd).toBe(0);
    const repaid = (await listOwn('perPage=1'))[0];
    expect(repaid?.refunds).toMatchObject([{ status: 'completed', amountVnd: 200_000, isPayoutFailed: false }]);
    expect(JSON.stringify(repaid)).not.toContain('123456789');
    expect(repaid?.isRefundedToSource).toBe(false);
    expect(repaid?.refundableVnd).toBe(0);
    // What was asked for already cannot be asked for again.
    const owed = { outstandingVnd: 0, refundableVnd: 150_000 };
    expect(await get(`orders/${ids.owed}`, customer)).toMatchObject(owed);
    expect(await get(`admin/orders/${ids.owed}`, staff)).toMatchObject(owed);
    expect(await get(`orders/${ids.asked}`, customer)).toMatchObject({ refundableVnd: 0 });
  });
});

describe('the orders of the shop', () => {
  it('are for staff only', async () => {
    for (const path of ['admin/orders', 'admin/orders/stats']) await get(path, customer, 403);
    await request(app.getHttpServer()).get('/api/v1/orders').expect(401);
  });

  it.each([
    ['q=dang thi hoa', ['stranger']],
    ['q=0912 345-678', ['stranger']],
    ['q=binh_100%25', ['stranger']],
    ['q=lan@test&status=SHIPPED&status=DELIVERED', ['delivered', 'shipped']],
    ['channel=COUNTER', ['counter']],
    ['attention=to_confirm', ['paid']],
    ['attention=cancellation', ['asked']],
    ['attention=unpaid', ['stranger', 'shipped', 'asked', 'paid', 'unpaid']],
    ["q=x'%20OR%201=1", []],
  ] as const)('are found by %s', async (query, expected) => {
    expect(await search(query)).toEqual(expected.map((name) => ids[name]));
  });

  it('are found by number and sorted by amount', async () => {
    for (const prefix of ['%23', 'MU', 'mu']) expect(await search(`q=${prefix}${ids.shipped}`)).toEqual([ids.shipped]);
    expect(await search('sort=totalVnd&direction=asc')).toEqual(Object.values(ids));
    await get('admin/orders?sort=phone', staff, 400);
    expect(await search('q=-')).toEqual([]);
  });

  it('show the customer and what is still to pay', async () => {
    const { items } = await get<IList<IAdminOrderRowView>>('admin/orders?attention=to_confirm', staff);
    expect(items).toMatchObject([
      { outstandingVnd: 800_000, customer: { id: 1, email: 'lan@test.example', firstName: 'Lan', lastName: 'Trần' } },
    ]);
    const { transfers } = await get<IAdminOrderDetailView>(`admin/orders/${ids.paid}`, staff);
    expect(transfers).toMatchObject([{ kind: 'receipt', externalReference: 'FT-1', actorUserId: 8 }]);
  });

  it('are summed up like the filters count them', async () => {
    expect(await get('admin/orders/stats', staff)).toEqual({
      processing: 4,
      toConfirm: 1,
      shipping: 1,
      receivableVnd: 3 * 800_000 + 2 * 1_000_000,
      unpaidOrders: 5,
      cancellationRequests: 1,
    });
  });
});

it('tells identity who bought', async () => {
  const purchases = app.get(OrderPurchaseSource);
  expect(await purchases.find([1, 2])).toEqual([{ userId: 1, completedOrders: 1, lastDeliveredAt: placedAt }]);
  expect(await purchases.listBuyers({ minOrders: 1, afterUserId: 0, limit: 10 })).toEqual([
    { userId: 1, completedOrders: 1 },
  ]);
  expect(await purchases.listBuyers({ minOrders: 2, afterUserId: 0, limit: 10 })).toEqual([]);
});

describe('the figures of orders, for those who may not know the customers', () => {
  const page = { page: 1, perPage: 50 };

  it('hold the number, the state, the total and the lines, and nothing else', async () => {
    const figures = await app.get(OrdersFacade).findFigures(ids.stranger);
    expect(figures).toEqual({
      ...{ id: ids.stranger, status: 'PROCESSING', paymentStatus: 'PENDING', totalVnd: 1_000_000 },
      ...{ createdAt: placedAt, deliveredAt: null },
      lines: [
        { productId: expect.any(Number) as number, productName: 'RX-78-2', quantity: 1, unitPriceVnd: 1_000_000 },
      ],
    });
    expect(await app.get(OrdersFacade).findFigures(999_999)).toBeNull();
  });

  it('are found by state, product and day, the newest first', async () => {
    const orders = app.get(OrdersFacade);
    const all = await orders.listFigures({}, page);
    expect(all.items.map(({ id }) => id)).toEqual(Object.values(ids).toReversed());
    expect(await orders.listFigures({}, { page: 2, perPage: 4 })).toMatchObject({
      total: 9,
      items: all.items.slice(4, 8).map(({ id }) => ({ id })),
    });
    const shipped = await orders.listFigures({ statuses: ['SHIPPED', 'CANCELLED'] }, page);
    expect(shipped.items.map(({ id }) => id)).toEqual([ids.repaid, ids.owed, ids.shipped]);
    const [{ productId } = { productId: 0 }] = all.items[0]!.lines;
    expect((await orders.listFigures({ productId }, page)).total).toBe(9);
    expect((await orders.listFigures({ productId: productId + 1 }, page)).total).toBe(0);
    expect((await orders.listFigures({ placedAfter: new Date(placedAt.getTime() + 1) }, page)).total).toBe(0);
  });
});
