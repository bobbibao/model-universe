import type { INestApplication } from '@nestjs/common';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { IAdminOrderView } from '#modules/sales/orders/application/queries/order.view.js';
import type { IActor } from '#platform/auth/actor.interface.js';
import { addProduct } from '#test/fakes/product-rows.js';
import { signedInAs } from '#test/support/fake-actor.resolver.js';
import { startApi } from '#test/support/test-apps.js';

const PRICE = 1_000_000;
const customer: IActor = { userId: 1, role: 'USER' };
const staff: IActor = { userId: 3, role: 'STAFF' };
const admin: IActor = { userId: 4, role: 'ADMIN' };
const recipient = { recipientName: 'Trần Lan', phone: '0912345678', address: '12 Hai Bà Trưng', city: 'Hà Nội' };
const DELIVERY = { channel: 'ASSISTED', fulfillment: 'DELIVERY', recipient };

let app: INestApplication<App>;
let sequelize: Sequelize;
let productId: number;
let sequence = 0;

beforeAll(async () => {
  app = await startApi();
  sequelize = app.get(Sequelize);
  await sequelize.query(`INSERT INTO identity."user"
      (id, email, password_hash, first_name, last_name, phone, role, is_active, created_at, updated_at)
    VALUES (1, 'lan@test.example', '-', 'Lan', 'Trần', '0912345678', 'USER', true, now(), now()),
           (2, 'lan.left@test.example', '-', 'Lan', 'Lê', NULL, 'USER', false, now(), now()),
           (3, 'lan.staff@test.example', '-', 'Lan', 'Ngô', NULL, 'STAFF', true, now(), now()),
           (4, 'admin@test.example', '-', 'An', 'Vũ', NULL, 'ADMIN', true, now(), now())`);
});
afterAll(() => app.close());
beforeEach(async () => {
  await sequelize.query('TRUNCATE outbox.messages');
  productId = await addProduct(sequelize);
});

const receiptNumber = () => `PT-2026-${String((sequence += 1)).padStart(4, '0')}`;
const cash = () => ({ method: 'CASH', externalReference: receiptNumber(), isMoneyVerified: true });
const transfer = () => ({ ...cash(), method: 'BANK_TRANSFER' });
const sale = (change: object = {}) => ({
  requestKey: `direct-sale-${(sequence += 1)}`,
  channel: 'COUNTER',
  fulfillment: 'HANDOVER',
  items: [{ productId, quantity: 2 }],
  expectedTotalVnd: 2 * PRICE,
  payment: cash(),
  ...change,
});

interface IAnswer {
  readonly orderId: number;
  readonly reason?: string;
}
const post = async (path: string, body: object, status: number, actor: IActor | null = staff): Promise<IAnswer> => {
  const call = request(app.getHttpServer()).post(`/api/v1/admin/${path}`).send(body);
  const response = await (actor ? call.set(signedInAs(actor)) : call);
  expect(response.status, JSON.stringify(response.body)).toBe(status);
  return response.body as IAnswer;
};
const sell = async (change: object = {}): Promise<number> => (await post('direct-sales', sale(change), 201)).orderId;
const refuse = async (change: object, status: number, reason?: string): Promise<void> => {
  const answer = await post('direct-sales', sale(change), status);
  if (reason) expect(answer.reason).toBe(reason);
};
const orderOf = async (id: number): Promise<IAdminOrderView> => {
  const response = await request(app.getHttpServer()).get(`/api/v1/admin/orders/${id}`).set(signedInAs(staff));
  expect(response.status).toBe(200);
  return response.body as IAdminOrderView;
};
const select = <T extends object>(sql: string, replacements: Record<string, unknown> = {}) =>
  sequelize.query<T>(sql, { type: QueryTypes.SELECT, replacements });
const shelf = async () =>
  (await select('SELECT stock, sold FROM products.product WHERE id = :productId', { productId }))[0];
const orderCount = async () => (await select<{ count: string }>('SELECT count(*) FROM orders."order"'))[0]?.count;
const completed = () =>
  select(`SELECT payload::jsonb -> 'orderId' AS id FROM outbox.messages WHERE topic = 'orders.OrderCompleted.v1'`);

describe('a sale at the counter', () => {
  it('hands goods over against cash: the order is delivered and paid, the stock and the receipt are written', async () => {
    const orderId = await sell();
    expect(await orderOf(orderId)).toMatchObject({
      userId: null,
      createdByUserId: staff.userId,
      salesChannel: 'COUNTER',
      directSale: { fulfillment: 'HANDOVER', payment: 'CASH' },
      status: 'DELIVERED',
      paymentStatus: 'PAID',
      paymentSource: 'CASH',
      totalVnd: 2 * PRICE,
      prepaidVnd: 0,
      recipientName: 'Khách lẻ',
      address: 'Nhận trực tiếp tại shop',
    });
    expect(await shelf()).toEqual({ stock: 3, sold: 2 });
    expect(
      await select('SELECT amount_vnd, actor_user_id FROM payments.order_receipt WHERE order_id = :orderId', {
        orderId,
      }),
    ).toEqual([{ amount_vnd: 2 * PRICE, actor_user_id: staff.userId }]);
    expect(await completed()).toHaveLength(1);
  });

  it('is one order when it is sent twice, also at the same time', async () => {
    const body = sale({ payment: transfer() });
    const answers = await Promise.all([post('direct-sales', body, 201), post('direct-sales', body, 201)]);
    expect(answers[0]).toEqual(answers[1]);
    expect(await post('direct-sales', body, 201)).toEqual(answers[0]);
    expect(await shelf()).toEqual({ stock: 3, sold: 2 });
    const changed = await post('direct-sales', { ...body, note: 'another sale' }, 409);
    expect(changed.reason).toBe('REQUEST_KEY_REUSED');
  });

  it('is one order when its goods come in another order the second time', async () => {
    const items = [
      { productId, quantity: 1 },
      { productId: await addProduct(sequelize), quantity: 1 },
    ];
    const body = sale({ items });
    const first = await post('direct-sales', body, 201);
    expect(await post('direct-sales', { ...body, items: items.toReversed() }, 201)).toEqual(first);
  });

  it('never sells the last unit twice', async () => {
    productId = await addProduct(sequelize, { stock: 1 });
    const one = () => sale({ items: [{ productId, quantity: 1 }], expectedTotalVnd: PRICE });
    const sent = [staff, admin].map((actor) =>
      request(app.getHttpServer()).post('/api/v1/admin/direct-sales').set(signedInAs(actor)).send(one()),
    );
    expect((await Promise.all(sent)).map(({ status }) => status).sort()).toEqual([201, 409]);
    expect(await shelf()).toEqual({ stock: 0, sold: 1 });
  });
});

describe('a sale that is delivered', () => {
  it('keeps money paid ahead as the upfront payment, which can go back', async () => {
    const orderId = await sell({ ...DELIVERY, customerUserId: customer.userId, payment: cash() });
    expect(await orderOf(orderId)).toMatchObject({
      userId: customer.userId,
      status: 'PROCESSING',
      paymentStatus: 'PAID',
      paymentPlan: 'full',
      paymentSource: 'CASH',
      prepaidVnd: 2 * PRICE,
      upfrontDueVnd: 2 * PRICE,
      address: '12 Hai Bà Trưng',
    });
    expect(
      await select('SELECT kind, amount_vnd FROM payments.order_prepayment WHERE order_id = :orderId', { orderId }),
    ).toEqual([{ kind: 'receipt', amount_vnd: 2 * PRICE }]);
    expect(await completed()).toEqual([]);

    const move = (status: string) =>
      request(app.getHttpServer())
        .put(`/api/v1/admin/orders/${orderId}/status`)
        .set(signedInAs(staff))
        .send({ status });
    expect((await move('SHIPPED')).status).toBe(200);
    expect((await move('DELIVERED')).status).toBe(200);
    expect(await completed()).toEqual([{ id: orderId }]);
  });

  it('may be paid on delivery, and gives its goods back when it is cancelled', async () => {
    const orderId = await sell({ ...DELIVERY, payment: null });
    expect(await orderOf(orderId)).toMatchObject({
      salesChannel: 'ASSISTED',
      status: 'PROCESSING',
      paymentStatus: 'PENDING',
      paymentPlan: null,
      paymentSource: 'COD',
      prepaidVnd: 0,
    });
    await request(app.getHttpServer())
      .put(`/api/v1/admin/orders/${orderId}/status`)
      .set(signedInAs(admin))
      .send({ status: 'CANCELLED', reason: 'out_of_stock' })
      .expect(200);
    expect(await shelf()).toMatchObject({ stock: 5 });
  });
});

describe('a direct sale is refused, and nothing changes,', () => {
  it('when goods, price or customer are not as staff saw them', async () => {
    const before = await orderCount();
    await refuse({ expectedTotalVnd: PRICE }, 409, 'PRICE_CHANGED');
    await refuse({ items: [{ productId, quantity: 6 }], expectedTotalVnd: 6 * PRICE }, 409, 'GOODS_NOT_AVAILABLE');
    await refuse({ customerUserId: 2 }, 400, 'CUSTOMER_NOT_ACTIVE');
    await refuse({ customerUserId: staff.userId }, 400, 'CUSTOMER_NOT_ACTIVE');
    const loss = await addProduct(sequelize, { import_price_vnd: PRICE + 1 });
    await refuse({ items: [{ productId: loss, quantity: 1 }], expectedTotalVnd: PRICE }, 409, 'PRICE_BELOW_COST');
    expect(await orderCount()).toBe(before);
    expect(await shelf()).toEqual({ stock: 5, sold: 0 });
  });

  it('when its receipt was used before, however the money came', async () => {
    const payment = cash();
    await sell({ payment });
    await refuse(
      { payment, items: [{ productId, quantity: 1 }], expectedTotalVnd: PRICE },
      409,
      'PAYMENT_REFERENCE_REUSED',
    );
    const again = { ...payment, method: 'BANK_TRANSFER', externalReference: payment.externalReference.toLowerCase() };
    await refuse({ ...DELIVERY, payment: again }, 409, 'PAYMENT_REFERENCE_REUSED');
    expect(await shelf()).toEqual({ stock: 3, sold: 2 });
  });

  it('when the form is not complete', async () => {
    const line = { productId, quantity: 1 };
    for (const change of [
      { payment: null },
      { payment: { ...cash(), isMoneyVerified: false } },
      { payment: { ...cash(), externalReference: 'PT-1' } },
      { items: [] },
      { items: [line, line] },
      { fulfillment: 'DELIVERY' },
      { ...DELIVERY, recipient: { ...recipient, phone: '' } },
      { recipient: { phone: 'abc' } },
    ])
      await refuse(change, 400);
  });

  it('to customers and guests', async () => {
    await post('direct-sales', sale(), 401, null);
    await post('direct-sales', sale(), 403, customer);
    await request(app.getHttpServer())
      .get('/api/v1/admin/direct-sales/customers?q=lan')
      .set(signedInAs(customer))
      .expect(403);
  });
});

it('finds active customers only, by name, phone or email address', async () => {
  const find = async (q: string): Promise<unknown> => {
    const path = `/api/v1/admin/direct-sales/customers?${new URLSearchParams({ q }).toString()}`;
    return (await request(app.getHttpServer()).get(path).set(signedInAs(staff))).body;
  };
  const lan = { id: 1, name: 'Trần Lan', email: 'lan@test.example', phone: '0912345678' };
  for (const text of ['tran lan', '0912 345', 'lan@test']) expect(await find(text)).toEqual([lan]);
  expect(await find('zz')).toEqual([]);
  expect(await find('l')).toMatchObject({ code: 'invalid_request' });
});
