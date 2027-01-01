import type { INestApplication } from '@nestjs/common';
import { CommandBus } from '@nestjs/cqrs';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { PaymentProblemDetectedPayload } from '#events/payments.events.js';
import { FailCheckoutOnPaymentProblemHandler } from '#modules/sales/checkout/application/event-handlers/fail-checkout-on-payment-problem.handler.js';
import { RememberAddressOnOrderPlacedHandler } from '#modules/sales/checkout/application/event-handlers/remember-address-on-order-placed.handler.js';
import { ShippingFacade } from '#modules/sales/shipping/index.js';
import type { ICheckoutView } from '#modules/sales/checkout/application/queries/checkout.view.js';
import { CheckoutFacade } from '#modules/sales/checkout/index.js';
import { CancelOverdueOrdersCommand } from '#modules/sales/orders/application/commands/cancel-overdue-orders/cancel-overdue-orders.command.js';
import { RecordProviderPaymentCommand } from '#modules/sales/payments/application/commands/record-provider-payment/record-provider-payment.command.js';
import { PAYMENT_GATEWAY } from '#modules/sales/payments/application/ports/payment-gateway.interface.js';
import type { IActor } from '#platform/auth/actor.interface.js';
import { FakeDelivery } from '#test/fakes/fake-delivery.js';
import { FakePaymentGateway, providerTransaction } from '#test/fakes/fake-payment-gateway.js';
import { addProduct } from '#test/fakes/product-rows.js';
import { signedInAs } from '#test/support/fake-actor.resolver.js';
import { insertRow } from '#test/support/insert-row.js';
import { startApi } from '#test/support/test-apps.js';

const DAY_MS = 86_400_000;
const PRICE = 1_000_000;
const customer: IActor = { userId: 1, role: 'USER' };
const stranger: IActor = { userId: 2, role: 'USER' };
const shipping = { recipientName: 'Trần Lan', phone: '0912345678', address: '12 Hai Bà Trưng', city: 'Hà Nội' };
const deliveryAddress = { provinceCode: '1', districtCode: '2', communeCode: '3', street: '12 Kim Mã' };

let app: INestApplication<App>;
let sequelize: Sequelize;
let gateway: FakePaymentGateway;
let delivery: FakeDelivery;
let productId: number;
let sequence = 0;

beforeAll(async () => {
  app = await startApi({
    override: (builder) =>
      builder
        .overrideProvider(PAYMENT_GATEWAY)
        .useValue((gateway = new FakePaymentGateway()))
        .overrideProvider(ShippingFacade)
        .useValue((delivery = new FakeDelivery())),
  });
  sequelize = app.get(Sequelize);
  await sequelize.query(`INSERT INTO identity."user"
      (id, email, password_hash, first_name, last_name, created_at, updated_at)
    SELECT id, id || '@test.example', '-', 'Test', 'User', now(), now() FROM unnest(ARRAY[1, 2]) id`);
});
afterAll(() => app.close());
beforeEach(async () => {
  gateway.isEnabled = true;
  gateway.duringCreate = () => Promise.resolve();
  await sequelize.query('DELETE FROM checkout.checkout_session; TRUNCATE outbox.messages');
  productId = await addProduct(sequelize, {});
});

const order = (change: object = {}) => ({
  requestKey: `checkout-${sequence++}`,
  items: [{ productId, quantity: 2 }],
  shipping,
  paymentPlan: 'deposit',
  expectedTotalVnd: 2 * PRICE,
  ...change,
});
const send = async <T = ICheckoutView>(path: string, body: object, status = 201, actor = customer): Promise<T> => {
  const response = await request(app.getHttpServer()).post(`/api/v1/${path}`).set(signedInAs(actor)).send(body);
  expect(response.status, JSON.stringify(response.body)).toBe(status);
  return response.body as T;
};
const open = (change: object = {}) => send('checkout/sessions', order(change));
const refuse = (change: object, status: number, reason?: string) =>
  send('checkout/sessions', order(change), status).then((body) => {
    expect(body).toMatchObject(reason === undefined ? {} : { reason });
  });
const read = async (id: number) =>
  (await request(app.getHttpServer()).get(`/api/v1/checkout/sessions/${id}`).set(signedInAs(customer)).expect(200))
    .body as ICheckoutView;

/** payOS reports money for the last QR. */
const pay = (amountVnd: number, reference = `FT-${sequence++}`, link = gateway.created.at(-1)!) =>
  app.get(CommandBus).execute(
    new RecordProviderPaymentCommand({
      providerOrderCode: link.providerOrderCode,
      amountVnd,
      transactions: [providerTransaction(reference, amountVnd)],
      verifiedBy: 'payos_webhook',
    }),
  );
const rows = <T extends object>(sql: string, replacements: Record<string, unknown> = {}) =>
  sequelize.query<T>(sql, { type: QueryTypes.SELECT, replacements });
const stock = async (id = productId) =>
  (await rows<{ stock: number; sold: number }>('SELECT stock, sold FROM products.product WHERE id = :id', { id }))[0];
const events = async <T>(topic: string) =>
  (
    await rows<{ payload: T }>('SELECT payload FROM outbox.messages WHERE topic = :topic ORDER BY created_at', {
      topic,
    })
  ).map(({ payload }) => payload);
const orderRow = async (id: number | null) =>
  (await rows<Record<string, unknown>>('SELECT * FROM orders."order" WHERE id = :id', { id }))[0];
const endCountdown = (id: number) =>
  sequelize.query(`UPDATE checkout.checkout_session SET expires_at = now() - interval '1 second' WHERE id = :id`, {
    replacements: { id },
  });
const addCode = async (change: object = {}): Promise<string> => {
  const code = `TET${sequence++}`;
  const now = new Date();
  await insertRow(sequelize, 'loyalty.coupon', {
    ...{ code, title: 'Tết', discount_percent: 10, created_at: now, updated_at: now },
    ...{ start_date: new Date(Date.now() - DAY_MS), expiration_date: new Date(Date.now() + DAY_MS) },
    ...change,
  });
  return code;
};
const usage = async (code: string) =>
  (await rows<{ usage_count: number }>('SELECT usage_count FROM loyalty.coupon WHERE code = :code', { code }))[0]
    ?.usage_count;
/** What the worker does with the events. */
const failOnProblem = async () => {
  const handler = app.get(FailCheckoutOnPaymentProblemHandler);
  for (const payload of await events<PaymentProblemDetectedPayload>('payments.PaymentProblemDetected.v1'))
    await handler.handle({ id: `problem-${sequence++}`, payload } as never);
};

describe('opening a checkout', () => {
  it('holds the goods and shows the QR for the deposit', async () => {
    const checkout = await open();
    expect(checkout).toMatchObject({
      status: 'OPEN',
      orderId: null,
      totalVnd: 2 * PRICE,
      upfrontDueVnd: 200_000,
      balanceVnd: 1_800_000,
      payment: { amountVnd: 200_000, description: `MUC${checkout.id}` },
      underpaid: null,
    });
    expect(await stock()).toEqual({ stock: 3, sold: 0 });
    expect(await rows('SELECT id FROM orders."order" WHERE user_id = 1')).toEqual([]);
  });

  it('is one checkout for one request, however often it is sent', async () => {
    const body = order();
    const [first, second] = await Promise.all([send('checkout/sessions', body), send('checkout/sessions', body)]);
    expect(second.id).toBe(first.id);
    expect((await stock())?.stock).toBe(3);
    const other = { ...body, paymentPlan: 'full' };
    expect(await send('checkout/sessions', other, 409)).toMatchObject({ reason: 'REQUEST_KEY_REUSED' });
  });

  it('waits until the customer pays or cancels the one before', async () => {
    const { id } = await open();
    await refuse({}, 409, 'CHECKOUT_PENDING');
    await send(`checkout/sessions/${id}/cancel`, {}, 404, stranger);
    expect(await send(`checkout/sessions/${id}/cancel`, {}, 200)).toMatchObject({ status: 'CANCELLED', payment: null });
    await send(`checkout/sessions/${id}/cancel`, {}, 200);
    expect((await stock())?.stock).toBe(5);
    await open();
  });

  it('gives the last unit to one customer', async () => {
    const last = { items: [{ productId, quantity: 3 }], expectedTotalVnd: 3 * PRICE };
    const responses = await Promise.all(
      [customer, stranger].map((actor) =>
        request(app.getHttpServer()).post('/api/v1/checkout/sessions').set(signedInAs(actor)).send(order(last)),
      ),
    );
    expect(responses.map(({ status }) => status).toSorted()).toEqual([201, 400]);
    expect((await stock())?.stock).toBe(2);
  });

  it('is refused for what the customer did not confirm or cannot buy', async () => {
    await refuse({ expectedTotalVnd: 2 * PRICE - 1 }, 409, 'PRICE_CHANGED');
    await refuse({ depositVnd: 100_000 }, 400, 'DEPOSIT_INVALID');
    await refuse({ items: [{ productId, quantity: 6 }] }, 400, 'CART_INVALID');
    await refuse({ items: [] }, 400);
    await refuse({ quoteId: 'made.up.id' }, 400, 'QUOTE_INVALID');
    await refuse({ fulfillmentMethod: 'COURIER_COD' }, 400);
    await refuse({ shipping: { ...shipping, address: '' } }, 400);
    expect((await stock())?.stock).toBe(5);
  });

  it('keeps nothing when payOS does not answer', async () => {
    gateway.duringCreate = () => Promise.reject(new Error('payOS is down.'));
    await send('checkout/sessions', order(), 500);
    expect((await stock())?.stock).toBe(5);
    gateway.isEnabled = false;
    await refuse({}, 503, 'PAYMENT_UNAVAILABLE');
  });

  it('takes the price of a quote, and refuses it once the price changed', async () => {
    const items = [{ productId, quantity: 2 }];
    const quoteOf = async () => (await send<{ quote: { id: string } }>('cart/quote', { items }, 200)).quote.id;
    const quoteId = await quoteOf();
    await sequelize.query('UPDATE products.product SET price_vnd = 900000 WHERE id = :productId', {
      replacements: { productId },
    });
    await refuse({ quoteId, expectedTotalVnd: 1_800_000 }, 409, 'PRICE_CHANGED');
    await open({ quoteId: await quoteOf(), expectedTotalVnd: 1_800_000 });
  });
});

describe('a paid checkout', () => {
  it('is an order with its deposit, and nobody else sees the checkout', async () => {
    const { id } = await open();
    await pay(200_000, 'FT-DEPOSIT');
    const { status, orderId, payment } = await read(id);
    expect({ status, payment }).toEqual({ status: 'COMPLETED', payment: null });
    expect(await orderRow(orderId)).toMatchObject({
      user_id: 1,
      status: 'PROCESSING',
      payment_status: 'PENDING',
      payment_plan: 'deposit',
      payment_source: 'TRANSFER_PLUS_COD',
      total_vnd: 2 * PRICE,
      prepaid_vnd: 200_000,
      upfront_due_vnd: 200_000,
      recipient_name: 'Trần Lan',
      city: 'Hà Nội',
    });
    expect(await stock()).toEqual({ stock: 3, sold: 2 });
    expect(await events('orders.OrderPlaced.v1')).toEqual([{ orderId, customerUserId: 1 }]);
    expect(await events('payments.PaymentConfirmed.v1')).toMatchObject([{ orderId, amountVnd: 200_000 }]);
    await request(app.getHttpServer()).get(`/api/v1/checkout/sessions/${id}`).set(signedInAs(stranger)).expect(404);
  });

  it('is paid in full with one transfer of everything', async () => {
    const { id } = await open({ paymentPlan: 'full' });
    await pay(2 * PRICE);
    expect(await orderRow((await read(id)).orderId)).toMatchObject({
      payment_status: 'PAID',
      payment_source: 'BANK_TRANSFER',
      prepaid_vnd: 2 * PRICE,
      requires_collection_confirmation: false,
    });
  });

  it('is one order when payOS reports it twice at once', async () => {
    await open();
    await Promise.all([pay(200_000, 'FT-TWICE'), pay(200_000, 'FT-TWICE')]);
    expect(await events('orders.OrderPlaced.v1')).toHaveLength(1);
    expect(await stock()).toEqual({ stock: 3, sold: 2 });
  });

  it('is an order whatever reference the customer gave another order', async () => {
    const { id } = await open();
    const link = gateway.created.at(-1)!;
    const requestKey = `checkout-session-${id}`;
    await send('orders', order({ requestKey, items: [{ productId, quantity: 1 }], expectedTotalVnd: PRICE }));
    await pay(200_000, 'FT-SAME-KEY', link);
    expect(await read(id)).toMatchObject({ status: 'COMPLETED' });
    await send('orders', order({ requestKey: `checkout-session/${id}` }), 400);
  });

  it('is found by asking payOS when its webhook got lost', async () => {
    const { id } = await open();
    const { providerOrderCode } = gateway.created.at(-1)!;
    gateway.remote.set(providerOrderCode, {
      status: 'PAID',
      amountVnd: 200_000,
      transactions: [providerTransaction('FT-LOST', 200_000)],
    });
    await sequelize.query('UPDATE checkout.checkout_session SET last_checked_at = NULL');
    expect((await read(id)).status).toBe('COMPLETED');
  });

  it('keeps the goods while too little money came', async () => {
    const { id } = await open();
    await pay(150_000, 'FT-SHORT');
    await failOnProblem();
    expect(await read(id)).toMatchObject({
      status: 'OPEN',
      payment: null,
      underpaid: { expectedVnd: 200_000, reference: 'PAYOS-FT-SHORT' },
    });
    expect((await stock())?.stock).toBe(3);
  });

  it('gives the money back to staff, not to an order, when the price changed meanwhile', async () => {
    const { id } = await open();
    await sequelize.query('UPDATE products.product SET price_vnd = 1200000 WHERE id = :productId', {
      replacements: { productId },
    });
    await pay(200_000);
    expect(await events('payments.PaymentProblemDetected.v1')).toMatchObject([
      { problem: 'not_applicable', unappliedVnd: 200_000, reason: 'PRICE_CHANGED' },
    ]);
    await failOnProblem();
    await failOnProblem();
    expect(await read(id)).toMatchObject({ status: 'FAILED', orderId: null });
    expect(await stock()).toEqual({ stock: 5, sold: 0 });
  });

  it('keeps its code for the customer who pays, and gives it back when they do not', async () => {
    const couponCode = await addCode({ usage_limit: 1 });
    const items = [{ productId, quantity: 1 }];
    const { totalVnd } = await send<{ totalVnd: number }>('cart/quote', { items, couponCode }, 200);
    const withCode = { items, couponCode, expectedTotalVnd: totalVnd, paymentPlan: 'full' };
    const first = await open(withCode);
    expect(await send('checkout/sessions', order(withCode), 400, stranger)).toMatchObject({ reason: 'COUPON_USED_UP' });
    await send(`checkout/sessions/${first.id}/cancel`, {}, 200);
    expect(await usage(couponCode)).toBe(0);

    const { id } = await open(withCode);
    await pay(totalVnd);
    expect(await read(id)).toMatchObject({ status: 'COMPLETED', orderId: expect.any(Number) as number });
    expect(await usage(couponCode)).toBe(1);
  });

  it('costs what the customer agreed to, also when the sale and the code end while they pay', async () => {
    const couponCode = await addCode({ discount_percent: 5 });
    const discountId = await insertRow(sequelize, 'pricing.product_discount', {
      ...{ product_id: productId, percent: 5, created_at: new Date(), updated_at: new Date() },
      ...{ starts_at: new Date(Date.now() - DAY_MS), ends_at: new Date(Date.now() + DAY_MS) },
    });
    const items = [{ productId, quantity: 1 }];
    const { totalVnd } = await send<{ totalVnd: number }>('cart/quote', { items, couponCode }, 200);
    expect(totalVnd).toBeLessThan(0.95 * PRICE);
    const { id } = await open({ items, couponCode, expectedTotalVnd: totalVnd, paymentPlan: 'full' });
    await sequelize.query('UPDATE pricing.product_discount SET ends_at = now() WHERE id = :discountId', {
      replacements: { discountId },
    });
    await sequelize.query('UPDATE loyalty.coupon SET expiration_date = now() WHERE code = :couponCode', {
      replacements: { couponCode },
    });
    await pay(totalVnd);
    const { orderId } = await read(id);
    expect(await orderRow(orderId)).toMatchObject({ total_vnd: totalVnd });
  });

  it('stays an order when a second transfer comes', async () => {
    const { id } = await open();
    const link = gateway.created.at(-1)!;
    await pay(200_000, 'FT-FIRST', link);
    await pay(200_000, 'FT-SECOND', link);
    await failOnProblem();
    expect((await read(id)).status).toBe('COMPLETED');
    expect(await events('orders.OrderPlaced.v1')).toHaveLength(1);
  });
});

// Each of these once waited for a second connection of the pool while it held the first.
describe('more requests at once than the database has connections', () => {
  const MANY = 15;

  it('make one order of the same request', async () => {
    const body = order();
    const answers = await Promise.all(Array.from({ length: MANY }, () => send<{ orderId: number }>('orders', body)));
    expect(new Set(answers.map(({ orderId }) => orderId)).size).toBe(1);
  });

  it('book the payments of as many checkouts', async () => {
    const payments: { userId: number; link: (typeof gateway.created)[number] }[] = [];
    for (let userId = 101; userId <= 100 + MANY; userId++) {
      await sequelize.query(`INSERT INTO identity."user"
          (id, email, password_hash, first_name, last_name, created_at, updated_at)
        VALUES (${userId}, '${userId}@test.example', '-', 'Test', 'User', now(), now())`);
      const items = [{ productId: await addProduct(sequelize, {}), quantity: 2 }];
      await send('checkout/sessions', order({ items }), 201, { userId, role: 'USER' });
      payments.push({ userId, link: gateway.created.at(-1)! });
    }
    await Promise.all(payments.map(({ userId, link }) => pay(200_000, `FT-MANY-${userId}`, link)));
    expect(await events('orders.OrderPlaced.v1')).toHaveLength(MANY);
  });
});

describe('a checkout whose time is over', () => {
  it('gives its goods back once', async () => {
    const { id } = await open();
    await endCountdown(id);
    await Promise.all([app.get(CheckoutFacade).expireOverdue(), app.get(CheckoutFacade).expireOverdue()]);
    expect((await read(id)).status).toBe('EXPIRED');
    expect((await stock())?.stock).toBe(5);
  });

  it('remembers on the order which ad brought the customer and whether they agreed to marketing', async () => {
    const cookies = {
      attribution: { utmSource: 'facebook', clickId: 'abc', clickIdType: 'fbclid', landingPath: '/vi' },
      consent: { v: 1, analytics: false, marketing: true },
    };
    const cookie = Object.entries(cookies).map(
      ([name, value]) => `${name}=${encodeURIComponent(JSON.stringify(value))}`,
    );
    const { body } = (await request(app.getHttpServer())
      .post('/api/v1/checkout/sessions')
      .set(signedInAs(customer))
      .set('Cookie', cookie.join('; '))
      .send(order())
      .expect(201)) as { body: ICheckoutView };
    await pay(200_000);
    expect(await orderRow((await read(body.id)).orderId)).toMatchObject({
      ...{ utm_source: 'facebook', click_id: 'abc', click_id_type: 'fbclid', has_marketing_consent: true },
    });
  });

  it('still becomes the order when the money comes late', async () => {
    const { id } = await open();
    await endCountdown(id);
    expect((await read(id)).status).toBe('EXPIRED');
    await pay(200_000);
    expect((await read(id)).status).toBe('COMPLETED');
    expect(await stock()).toEqual({ stock: 3, sold: 2 });
  });

  it('is refused when somebody else bought the goods', async () => {
    const { id } = await open();
    await endCountdown(id);
    await read(id);
    await sequelize.query('UPDATE products.product SET stock = 1 WHERE id = :productId', {
      replacements: { productId },
    });
    await pay(200_000);
    await failOnProblem();
    expect((await read(id)).status).toBe('FAILED');
    expect(await stock()).toEqual({ stock: 1, sold: 0 });
  });
});

describe('the delivery', () => {
  it('by courier adds the fee, keeps the names of its areas and remembers the address', async () => {
    const { id } = await open({
      fulfillmentMethod: 'COURIER_COD',
      deliveryAddress,
      shipping: { recipientName: 'Trần Lan', phone: '0912345678' },
      expectedTotalVnd: 2 * PRICE + 30_000,
    });
    expect(await read(id)).toMatchObject({ shippingFeeVnd: 30_000, carrierName: 'Fake Express' });
    // The carrier is dearer by now, but the customer pays what they saw.
    delivery.feeVnd = 45_000;
    await pay(200_000);
    delivery.feeVnd = 30_000;
    const { orderId } = await read(id);
    expect(await orderRow(orderId)).toMatchObject({
      address: '12 Kim Mã',
      ward: 'Kim Mã',
      city: 'Hà Nội',
      commune_code: '3',
      shipping_fee_vnd: 30_000,
      shipping_fee_payer: 'shop',
      fulfillment_method: 'COURIER_COD',
    });
    const placed = { id: `placed-${id}`, payload: { orderId, customerUserId: 1 } };
    await app.get(RememberAddressOnOrderPlacedHandler).handle(placed as never);
    const { body } = await request(app.getHttpServer()).get('/api/v1/addresses').set(signedInAs(customer));
    expect(JSON.stringify(body)).toContain('12 Kim Mã');
  });

  it('at the shop uses the address of the shop and a code', async () => {
    const date = new Date(Date.now() + 3 * DAY_MS).toISOString().slice(0, 10);
    const { id } = await open({ fulfillmentMethod: 'DIRECT_MEETING', meeting: { date, slot: '12-15' } });
    await pay(200_000);
    const row = await orderRow((await read(id)).orderId);
    expect(row).toMatchObject({
      address: '1 Lê Lợi',
      city: 'Đà Nẵng',
      meeting: { status: 'WAITING_FOR_APPOINTMENT', requested: { date, slot: '12-15' } },
    });
    expect(row?.handover_code).toMatch(/^\d{6}$/);
    delivery.showroom = null;
    await refuse({ fulfillmentMethod: 'DIRECT_MEETING', meeting: { date, slot: '12-15' } }, 409, 'SHOWROOM_MISSING');
  });
});

describe('an order without online payment', () => {
  it('waits for the transfer, is placed once and gives voucher and goods back when nobody pays', async () => {
    gateway.isEnabled = false;
    const code = await addCode();
    const items = [{ productId, quantity: 2 }];
    const { totalVnd } = await send<{ totalVnd: number }>('cart/quote', { items, couponCode: code }, 200);
    expect(totalVnd).toBeLessThan(2 * PRICE);
    const body = order({ couponCode: code, expectedTotalVnd: totalVnd });
    const [first, second] = await Promise.all([
      send<{ orderId: number }>('orders', body),
      send<{ orderId: number }>('orders', body),
    ]);
    expect(second).toEqual(first);
    expect(await send('orders', { ...body, paymentPlan: 'full' }, 409)).toMatchObject({ reason: 'REQUEST_KEY_REUSED' });
    expect(await usage(code)).toBe(1);
    expect(await stock()).toEqual({ stock: 3, sold: 2 });

    await sequelize.query(
      `UPDATE orders."order" SET payment_due_at = now() - interval '1 minute' WHERE id = :orderId`,
      {
        replacements: first,
      },
    );
    await app.get(CommandBus).execute(new CancelOverdueOrdersCommand());
    expect((await orderRow(first.orderId))?.status).toBe('CANCELLED');
    expect(await usage(code)).toBe(0);
    expect(await stock()).toEqual({ stock: 5, sold: 0 });
  });
});
