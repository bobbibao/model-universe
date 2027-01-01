import type { INestApplication } from '@nestjs/common';
import { CommandBus } from '@nestjs/cqrs';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { StockFacade } from '#modules/catalog/inventory/index.js';
import { FollowOrderOnOrderCancelledHandler } from '#modules/sales/reservations/application/event-handlers/follow-order-on-order-cancelled.handler.js';
import { FollowOrderOnOrderCompletedHandler } from '#modules/sales/reservations/application/event-handlers/follow-order-on-order-completed.handler.js';
import type { IHoldDetailView } from '#modules/sales/reservations/application/queries/get-hold/get-hold.query.js';
import type { IOwnHoldView } from '#modules/sales/reservations/application/queries/get-own-hold/get-own-hold.query.js';
import type { IAdminHoldView } from '#modules/sales/reservations/application/queries/hold.view.js';
import type { IHoldQuote } from '#modules/sales/reservations/application/queries/quote-hold/quote-hold.query.js';
import { HOLD_RULE_VERSION } from '#modules/sales/reservations/domain/hold-terms.js';
import { ReservationsFacade } from '#modules/sales/reservations/index.js';
import { RecordProviderPaymentCommand } from '#modules/sales/payments/application/commands/record-provider-payment/record-provider-payment.command.js';
import { PAYMENT_GATEWAY } from '#modules/sales/payments/application/ports/payment-gateway.interface.js';
import type { IActor } from '#platform/auth/actor.interface.js';
import { FakePaymentGateway, providerTransaction } from '#test/fakes/fake-payment-gateway.js';
import { addProduct } from '#test/fakes/product-rows.js';
import { signedInAs } from '#test/support/fake-actor.resolver.js';
import { insertRow } from '#test/support/insert-row.js';
import { startApi } from '#test/support/test-apps.js';

const DAY_MS = 86_400_000;
const PRICE = 1_000_000;
const customer: IActor = { userId: 1, role: 'USER' };
const stranger: IActor = { userId: 2, role: 'USER' };
const staff: IActor = { userId: 8, role: 'STAFF', scopes: ['finance', 'compliance'] };
const plainAdmin: IActor = { userId: 9, role: 'ADMIN' };
const admin: IActor = { userId: 9, role: 'ADMIN', scopes: ['finance', 'compliance'] };
const adminWithoutScopes: IActor = { userId: 9, role: 'ADMIN' };
const recipient = { recipientName: 'Trần Lan', phone: '0912345678', address: '12 Hai Bà Trưng', city: 'Hà Nội' };
const account = { bank: '970422', number: '0123456789', holder: 'TRAN LAN' };

let app: INestApplication<App>;
let sequelize: Sequelize;
let gateway: FakePaymentGateway;
let productId: number;
let sequence = 0;

const now = () => new Date();
const held = (columns: object = {}) => addProduct(sequelize, { ownership_verified_at: now(), ...columns });
const rows = <T extends object = Record<string, unknown>>(sql: string, replacements: Record<string, unknown> = {}) =>
  sequelize.query<T>(sql, { type: QueryTypes.SELECT, replacements });

beforeAll(async () => {
  app = await startApi({
    override: (builder) => builder.overrideProvider(PAYMENT_GATEWAY).useValue((gateway = new FakePaymentGateway())),
  });
  sequelize = app.get(Sequelize);
  await sequelize.query(`INSERT INTO identity."user"
      (id, email, password_hash, first_name, last_name, phone, created_at, updated_at)
    SELECT id, id || '@test.example', '-', 'Lan', 'Trần', '', now(), now()
      FROM unnest(ARRAY[1, 2, 8, 9]) id`);
  await insertRow(sequelize, 'policies.commerce_policy', {
    name: 'reservation',
    version: 3,
    settings: JSON.stringify({ ruleVersion: HOLD_RULE_VERSION }),
    approved_by_user_id: 9,
    reason: 'Test',
    created_at: now(),
  });
});
afterAll(() => app.close());
beforeEach(async () => {
  gateway.isEnabled = true;
  await sequelize.query('TRUNCATE outbox.messages');
  productId = await held();
});

const send = async <T = IOwnHoldView>(path: string, body: object, actor = customer, status = 200): Promise<T> => {
  const response = await request(app.getHttpServer())
    .post(`/api/v1/${path}`)
    .set({ ...signedInAs(actor), 'Idempotency-Key': `hold-key-${sequence++}` })
    .send(body);
  expect(response.status, JSON.stringify(response.body)).toBe(status);
  return response.body as T;
};
const get = async <T>(path: string, actor: IActor, status = 200): Promise<T> => {
  const response = await request(app.getHttpServer()).get(`/api/v1/${path}`).set(signedInAs(actor));
  expect(response.status, JSON.stringify(response.body)).toBe(status);
  return response.body as T;
};
const holdRequest = (change: object = {}) => ({
  requestKey: `HOLD-REQUEST-${sequence++}`,
  productId,
  quantity: 1,
  termsAccepted: true,
  termsVersion: HOLD_RULE_VERSION,
  expectedTotalVnd: PRICE,
  ...change,
});
const create = (change: object = {}, actor = customer) => send('reservations', holdRequest(change), actor, 201);
const own = (id: number) => get<IOwnHoldView>(`reservations/${id}`, customer);
const newReference = () => `FT-HOLD-${sequence++}`;
/** An admin of the finance desk saw the money on the bank statement. */
const transfer = (id: number, amountVnd: number, externalReference = newReference(), status = 200) =>
  send<IHoldDetailView>(
    `admin/reservations/${id}/payments`,
    { amountVnd, externalReference, bankEvidenceReference: 'STATEMENT-1', reason: 'Seen', moneyVerified: true },
    admin,
    status,
  );
const openLink = (id: number, amountVnd: number, status = 200) =>
  send<{ amountVnd: number; description: string; reason?: string }>(
    `reservations/${id}/payment-link`,
    { amountVnd },
    customer,
    status,
  );
const act = (id: number, action: string, body: object = { reason: 'Decided' }, status = 200) =>
  send<IHoldDetailView>(`admin/reservations/${id}/${action}`, body, admin, status);
/** payOS reports transfers for a QR. */
const payosReports = (
  transfers: readonly (readonly [reference: string, amountVnd: number])[],
  link = gateway.created.at(-1)!,
) =>
  app.get(CommandBus).execute(
    new RecordProviderPaymentCommand({
      providerOrderCode: link.providerOrderCode,
      amountVnd: transfers.reduce((sum, [, amountVnd]) => sum + amountVnd, 0),
      transactions: transfers.map(([reference, amountVnd]) => providerTransaction(reference, amountVnd)),
      verifiedBy: 'payos_webhook',
    }),
  );
const stock = async (id = productId) =>
  (await rows<{ stock: number; sold: number }>('SELECT stock, sold FROM products.product WHERE id = :id', { id }))[0];
const events = async (type: string) =>
  (
    await rows<{ payload: object }>('SELECT payload FROM outbox.messages WHERE topic = :type ORDER BY created_at', {
      type,
    })
  ).map(({ payload }) => payload);
const orderRow = async (id: number | null) => (await rows('SELECT * FROM orders."order" WHERE id = :id', { id }))[0];
const moveDeadline = (id: number, expiresAt: Date) =>
  sequelize.query('UPDATE reservations.reservation SET expires_at = :expiresAt WHERE id = :id', {
    replacements: { id, expiresAt },
  });
const running = async (paidVnd = 200_000, change: object = {}) => {
  const { id } = await create(change);
  await transfer(id, paidVnd);
  return id;
};
const askForDelivery = (id: number, status = 200) =>
  send(
    `reservations/${id}/delivery`,
    { deliveryMethod: 'delivery', recipient: { ...recipient, note: 'Gọi trước' } },
    customer,
    status,
  );
const SHOWROOM = { name: 'Model Universe', address: '2 Lê Lợi', city: 'Đà Nẵng', phone: '0901234567' };
/** In Vietnam, `days` from now. */
const dayAhead = (days: number) => new Date(Date.now() + (days * 24 + 7) * 3_600_000).toISOString().slice(0, 10);
const askToCollect = (id: number, date = dayAhead(3), status = 200) =>
  send<IOwnHoldView & { reason?: string }>(
    `reservations/${id}/delivery`,
    {
      deliveryMethod: 'pickup',
      recipient: { recipientName: 'Trần Lan', phone: '0912345678' },
      meeting: { date, slot: '12-15' },
    },
    customer,
    status,
  );
/** A hold that became an order. */
const ordered = async (paidVnd = 200_000, change: object = {}) => {
  const id = await running(paidVnd, change);
  await askForDelivery(id);
  const { orderId } = await act(id, 'confirm-delivery', {});
  return { id, orderId: orderId! };
};
const addVoucher = async () => {
  const code = `TET-${sequence++}`;
  await insertRow(sequelize, 'loyalty.coupon', {
    code,
    title: 'Tết',
    discount_percent: 10,
    start_date: new Date(Date.now() - DAY_MS),
    expiration_date: new Date(Date.now() + DAY_MS),
    created_at: now(),
    updated_at: now(),
  });
  return code;
};
const usesOf = async (code: string) =>
  (await rows<{ usage_count: number }>('SELECT usage_count FROM loyalty.coupon WHERE code = :code', { code }))[0]
    ?.usage_count;
const orderEnded = async (kind: 'cancelled' | 'completed', orderId: number) => {
  const handler = app.get<FollowOrderOnOrderCancelledHandler | FollowOrderOnOrderCompletedHandler>(
    kind === 'cancelled' ? FollowOrderOnOrderCancelledHandler : FollowOrderOnOrderCompletedHandler,
  );
  await handler.handle({ id: `order-event-${sequence++}`, payload: { orderId } } as never);
};

describe('asking for a hold', () => {
  it('quotes the price, the smallest deposit and the terms', async () => {
    const quote = await send<IHoldQuote>('reservations/quote', { productId, quantity: 2 });
    expect(quote).toMatchObject({
      canBeHeld: true,
      totalVnd: 2 * PRICE,
      minimumInitialVnd: 400_000,
      ruleVersion: HOLD_RULE_VERSION,
      days: [10, 15, 25, 30, 45],
    });
    const other = await addProduct(sequelize, {});
    expect(await send<IHoldQuote>('reservations/quote', { productId: other, quantity: 1 })).toMatchObject({
      canBeHeld: false,
    });
    expect(await send('reservations/quote', { productId, quantity: 6 }, customer, 409)).toMatchObject({
      reason: 'OUT_OF_STOCK',
    });
  });

  it('takes no goods before the money, and is one hold however often it is sent', async () => {
    const body = holdRequest();
    const holds = await Promise.all([1, 2, 3].map(() => send('reservations', body, customer, 201)));
    expect(new Set(holds.map(({ id }) => id)).size).toBe(1);
    expect(holds[0]).toMatchObject({ status: 'awaiting_payment', paidVnd: 0, isStockHeld: false, policyVersion: 3 });
    expect((await stock())?.stock).toBe(5);
    expect(await send('reservations', { ...body, quantity: 2 }, customer, 409)).toMatchObject({
      reason: 'REQUEST_KEY_REUSED',
    });
  });

  it('refuses another price, other terms, and goods that cannot be held', async () => {
    expect(await send('reservations', holdRequest({ expectedTotalVnd: PRICE - 1 }), customer, 409)).toMatchObject({
      reason: 'PRICE_CHANGED',
    });
    await send('reservations', holdRequest({ termsAccepted: false }), customer, 400);
    await send('reservations', holdRequest({ termsVersion: 'legacy' }), customer, 400);
    await send('reservations', holdRequest({ quantity: 101 }), customer, 400);
    const unverified = await addProduct(sequelize, {});
    const hidden = await held({ listing_status: 'draft' });
    for (const id of [unverified, hidden])
      expect(await send('reservations', holdRequest({ productId: id }), customer, 409)).toMatchObject({
        reason: 'PRODUCT_NOT_HOLDABLE',
      });
  });

  it('answers more requests at once than the database has connections', async () => {
    const holds = await Promise.all(Array.from({ length: 15 }, () => create()));
    expect(new Set(holds.map(({ id }) => id)).size).toBe(15);
  });
});

describe('money staff saw at the bank', () => {
  it('holds the goods from a fifth on, and the deadline follows the deposit', async () => {
    const { id } = await create({ quantity: 2, expectedTotalVnd: 2 * PRICE });
    expect(await transfer(id, 100_000)).toMatchObject({
      status: 'awaiting_payment',
      paidVnd: 100_000,
      expiresAt: null,
    });
    expect((await stock())?.stock).toBe(5);
    const started = await transfer(id, 300_000);
    expect(started).toMatchObject({ status: 'holding', isStockHeld: true, paymentState: 'HOLD_ACTIVE' });
    expect(+new Date(started.expiresAt!) - +new Date(started.startedAt!)).toBe(10 * DAY_MS);
    expect(await stock()).toEqual({ stock: 3, sold: 0 });
    const more = await transfer(id, 1_000_000);
    expect(more.startedAt).toBe(started.startedAt);
    expect(+new Date(more.expiresAt!) - +new Date(more.startedAt!)).toBe(45 * DAY_MS);
    expect(await transfer(id, 600_000)).toMatchObject({ status: 'PAID_IN_FULL', expiresAt: null, remainingVnd: 0 });
    expect((await stock())?.stock).toBe(3);
    expect(await events('reservations.Paid.v1')).toHaveLength(4);
  });

  it('counts a reference once, whoever writes it down and however it is written', async () => {
    const { id } = await create();
    const reference = newReference();
    await Promise.all([1, 2, 3].map(() => transfer(id, 200_000, reference)));
    await transfer(id, 200_000, `PAYOS-${reference}`);
    expect(await own(id)).toMatchObject({ paidVnd: 200_000 });
    expect((await stock())?.stock).toBe(4);
    const other = await create();
    for (const [holdId, amountVnd] of [
      [id, 300_000],
      [other.id, 200_000],
    ] as const)
      expect(await transfer(holdId, amountVnd, reference, 409)).toMatchObject({ reason: 'PAYMENT_REFERENCE_REUSED' });
  });

  it('is kept apart when it does not fit', async () => {
    const id = await running();
    const tooMuch = await transfer(id, 900_000);
    expect(tooMuch).toMatchObject({ paidVnd: 200_000, needsReconciliation: true, status: 'holding' });
    expect(tooMuch.money).toMatchObject({ unallocatedVnd: 900_000, unresolvedDepositVnd: 900_000 });
    expect(tooMuch.money?.payments.map(({ kind }) => kind)).toEqual(['receipt', 'unallocated_receipt']);
    expect(await events('reservations.PaymentUnallocated.v1')).toMatchObject([
      { reservationId: id, amountVnd: 900_000 },
    ]);
    // The customer learns neither who looked at the bank account nor what they wrote down there.
    const { payments, events: history } = await own(id);
    const entry = ['action', 'createdAt', 'id', 'reason'];
    const payment = ['amountVnd', 'createdAt', 'externalReference', 'id', 'kind', 'reason'];
    expect(new Set(payments.map((one) => Object.keys(one).sort().join()))).toEqual(new Set([payment.join()]));
    expect(new Set(history.map((one) => Object.keys(one).sort().join()))).toEqual(new Set([entry.join()]));
    // Nothing counts until staff settled it.
    expect(await transfer(id, 1)).toMatchObject({ paidVnd: 200_000 });
    await askForDelivery(id, 409);
  });

  it('never wakes an expired hold', async () => {
    const id = await running();
    await moveDeadline(id, new Date(Date.now() - 1000));
    expect(await transfer(id, 800_000)).toMatchObject({
      status: 'expired',
      paidVnd: 200_000,
      needsReconciliation: true,
    });
  });

  it('gives the last unit to one of many customers who pay at the same time', async () => {
    productId = await held({ stock: 1 });
    const holds = await Promise.all(Array.from({ length: 15 }, () => create()));
    const paid = await Promise.all(holds.map(({ id }) => transfer(id, 200_000)));
    expect(paid.filter(({ isStockHeld }) => isStockHeld)).toHaveLength(1);
    expect(paid.filter(({ needsReconciliation }) => needsReconciliation)).toHaveLength(14);
    expect((await stock())?.stock).toBe(0);
  });
});

describe('money payOS confirmed', () => {
  it('starts the hold with a QR for the amount the customer chose', async () => {
    const { id } = await create();
    expect(await openLink(id, 250_000)).toMatchObject({ amountVnd: 250_000, description: `H${id}` });
    expect(gateway.created.at(-1)!.returnUrl).toContain(`/vi/reservations?hold=${id}`);
    await openLink(id, 250_000);
    expect(await openLink(id, 300_000, 409)).toMatchObject({ reason: 'PAYMENT_LINK_OPEN' });
    expect(await openLink(id, PRICE + 1, 409)).toMatchObject({ reason: 'PAYMENT_AMOUNT' });

    const reference = newReference();
    await Promise.all([1, 2, 3].map(() => payosReports([[reference, 250_000]])));
    const paid = await own(id);
    expect(paid).toMatchObject({ status: 'holding', paidVnd: 250_000 });
    expect(paid.payments).toMatchObject([{ kind: 'receipt', externalReference: `PAYOS-${reference}` }]);
    expect((await stock())?.stock).toBe(4);
    // The rest, with a QR of its own.
    await openLink(id, 750_000);
    await payosReports([[newReference(), 750_000]]);
    expect(await own(id)).toMatchObject({ status: 'PAID_IN_FULL', paidVnd: PRICE });
    await openLink(id, 1, 409);
    // No order got this money.
    expect(
      await rows('SELECT id FROM payments.order_prepayment WHERE external_reference LIKE :id', { id: `%${reference}` }),
    ).toEqual([]);
  });

  it('counts a transfer once when staff wrote it down first', async () => {
    const { id } = await create();
    await openLink(id, 250_000);
    const reference = newReference();
    await transfer(id, 250_000, reference);
    await payosReports([[reference, 250_000]]);
    expect(await own(id)).toMatchObject({ paidVnd: 250_000, needsReconciliation: false });
    expect(await events('payments.PaymentProblemDetected.v1')).toEqual([]);
  });

  it('keeps another amount and a second payment apart, each once', async () => {
    const { id } = await create();
    await openLink(id, 250_000);
    const [first, second] = [newReference(), newReference()];
    await payosReports([[first, 200_000]]);
    expect(await own(id)).toMatchObject({
      status: 'awaiting_payment',
      unallocatedVnd: 200_000,
      needsReconciliation: true,
    });
    await payosReports([
      [first, 200_000],
      [second, 50_000],
    ]);
    await payosReports([[second, 50_000]]);
    expect(await own(id)).toMatchObject({ unallocatedVnd: 250_000, paidVnd: 0 });
    expect((await stock())?.stock).toBe(5);
  });

  it('reports a transfer that already paid for something else', async () => {
    const other = await create();
    const reference = newReference();
    await transfer(other.id, 250_000, reference);
    const { id } = await create();
    await openLink(id, 250_000);
    await payosReports([[reference, 250_000]]);
    await payosReports([[reference, 250_000]]);
    expect(await own(id)).toMatchObject({ paidVnd: 0, unallocatedVnd: 0 });
    expect(await events('payments.PaymentProblemDetected.v1')).toMatchObject([
      { payable: { type: 'reservation', id }, reason: 'PAYMENT_REFERENCE_REUSED', unappliedVnd: 250_000 },
    ]);
  });

  it('is found when the customer comes back and the webhook is lost', async () => {
    const { id } = await create();
    await openLink(id, 200_000);
    const { providerOrderCode } = gateway.created.at(-1)!;
    gateway.remote.set(providerOrderCode, {
      status: 'PAID',
      amountVnd: 200_000,
      transactions: [providerTransaction(newReference(), 200_000)],
    });
    await send(`reservations/${id}/payment/reconcile`, {}, stranger, 404);
    expect(await send(`reservations/${id}/payment/reconcile`, {})).toMatchObject({ status: 'holding' });
  });

  it('is kept for a link of the old shop', async () => {
    const { id } = await create();
    await insertRow(sequelize, 'payments.payment_link', {
      payable_type: 'reservation',
      payable_id: id,
      provider_order_code: 1_765_000_000_001,
      amount_vnd: 200_000,
      status: 'EXPIRED',
    });
    await payosReports([[newReference(), 200_000]], { providerOrderCode: 1_765_000_000_001 } as never);
    expect(await own(id)).toMatchObject({ status: 'holding', paidVnd: 200_000 });
  });

  it('for many holds at once needs no second database connection', async () => {
    productId = await held({ stock: 15 });
    const links = [];
    for (const { id } of await Promise.all(Array.from({ length: 15 }, () => create()))) {
      await openLink(id, 200_000);
      links.push(gateway.created.at(-1)!);
    }
    await Promise.all(links.map((link) => payosReports([[newReference(), 200_000]], link)));
    expect((await stock())?.stock).toBe(0);
  });
});

describe('the order of a hold', () => {
  it('gets the goods, the deposit and the voucher once', async () => {
    const couponCode = await addVoucher();
    const quote = await send<IHoldQuote>('reservations/quote', { productId, quantity: 1, couponCode });
    expect(quote.totalVnd).toBeLessThan(PRICE);
    const id = await running(500_000, { couponCode, expectedTotalVnd: quote.totalVnd });
    expect(await usesOf(couponCode)).toBe(1);
    await askForDelivery(id);
    await send(`reservations/${id}/payment-link`, { amountVnd: 100_000 });
    const confirmed = await Promise.all([1, 2, 3].map(() => act(id, 'confirm-delivery', {})));
    const [{ orderId }] = confirmed as [IHoldDetailView];
    // Nobody can pay the hold any more: the rest is collected on delivery.
    expect(gateway.cancelled).toContain(gateway.created.at(-1)!.providerOrderCode);
    expect(confirmed.map((hold) => hold.orderId)).toEqual([orderId, orderId, orderId]);
    expect(confirmed[0]).toMatchObject({ status: 'fulfilling', depositTransferredVnd: 500_000 });
    // With what they cost, so a cancelled order gives them back at the same price.
    expect(await app.get(StockFacade).costsOfOrders([orderId!])).toMatchObject([{ productId, quantity: 1 }]);
    expect(await orderRow(orderId)).toMatchObject({
      user_id: 1,
      status: 'PROCESSING',
      payment_status: 'PENDING',
      payment_plan: 'deposit',
      payment_source: 'TRANSFER_PLUS_COD',
      subtotal_vnd: PRICE,
      total_vnd: quote.totalVnd,
      prepaid_vnd: 500_000,
      upfront_due_vnd: 500_000,
      coupon_code: couponCode,
      confirmed_by_user_id: 9,
      recipient_name: 'Trần Lan',
    });
    expect((await orderRow(orderId))?.note).toContain(`Gọi trước\nTừ giữ hàng #${id} · giao hàng`);
    expect(
      await rows(
        'SELECT kind, amount_vnd, external_reference FROM payments.order_prepayment WHERE order_id = :orderId',
        { orderId },
      ),
    ).toEqual([{ kind: 'receipt', amount_vnd: 500_000, external_reference: `HOLD-${id}` }]);
    expect(await stock()).toEqual({ stock: 4, sold: 1 });
    expect(await usesOf(couponCode)).toBe(1);
    // The deposit belongs to the order now, so the hold owes nothing.
    expect((await act(id, 'dispute')).money).toMatchObject({ unresolvedDepositVnd: 0 });
  });

  it('is paid when the hold was paid in full', async () => {
    const { orderId } = await ordered(PRICE);
    expect(await orderRow(orderId)).toMatchObject({ payment_status: 'PAID', payment_plan: 'full', prepaid_vnd: PRICE });
  });

  it('waits for the visit the customer asked for, and is paid at the handover', async () => {
    const id = await running();
    expect(await askToCollect(id, undefined, 409)).toMatchObject({ reason: 'SHOWROOM_MISSING' });
    const saved = await request(app.getHttpServer())
      .put('/api/v1/admin/shipping/showroom')
      .set(signedInAs(admin))
      .send(SHOWROOM);
    expect(saved.status).toBe(200);
    expect(await askToCollect(id, dayAhead(-1), 400)).toMatchObject({ reason: 'MEETING_INVALID' });
    const date = dayAhead(3);
    expect(await askToCollect(id, date)).toMatchObject({
      status: 'delivery_requested',
      deliveryMethod: 'pickup',
      recipient: { address: '2 Lê Lợi', city: 'Đà Nẵng', meeting: { date, slot: '12-15', note: null } },
    });

    const { orderId } = await act(id, 'confirm-delivery', {});
    const order = (await orderRow(orderId)) as { handover_code: string };
    expect(order).toMatchObject({
      fulfillment_method: 'DIRECT_MEETING',
      address: '2 Lê Lợi',
      prepaid_vnd: 200_000,
      handover_code: expect.stringMatching(/^\d{6}$/),
      meeting: { status: 'WAITING_FOR_APPOINTMENT', requested: { date, slot: '12-15' } },
    });
    const at = `${date}T13:00:00+07:00`;
    await send(`admin/orders/${orderId}/meeting/confirm`, { address: '2 Lê Lợi', at }, admin, 204);
    const handover = { handoverCode: order.handover_code, itemsChecked: true, moneyVerified: true };
    await send(`admin/orders/${orderId}/handover`, { ...handover, amountVnd: PRICE - 200_000 }, admin, 204);
    expect(await orderRow(orderId)).toMatchObject({ status: 'DELIVERED', payment_status: 'PAID' });
  });

  it('gives the goods back once when it is cancelled, and the hold follows', async () => {
    const couponCode = await addVoucher();
    const { totalVnd } = await send<IHoldQuote>('reservations/quote', { productId, quantity: 1, couponCode });
    const { id, orderId } = await ordered(500_000, { couponCode, expectedTotalVnd: totalVnd });
    expect(await act(id, 'cancel', undefined, 409)).toMatchObject({ reason: 'HOLD_HAS_ORDER' });
    // An event that came too early changes nothing: the order itself decides.
    await orderEnded('cancelled', orderId);
    expect(await own(id)).toMatchObject({ status: 'fulfilling' });
    await sequelize.query('TRUNCATE outbox.messages');
    const response = await request(app.getHttpServer())
      .put(`/api/v1/admin/orders/${orderId}/status`)
      .set(signedInAs(admin))
      .send({ status: 'CANCELLED', reason: 'out_of_stock' });
    expect(response.status, JSON.stringify(response.body)).toBeLessThan(300);
    await Promise.all([orderEnded('cancelled', orderId), orderEnded('cancelled', orderId)]);
    const followed = await own(id);
    expect(followed).toMatchObject({ status: 'cancelled', isStockHeld: false, unresolvedDepositVnd: 0 });
    expect(followed.events.filter(({ action }) => action === 'order_cancelled')).toHaveLength(1);
    expect(await stock()).toEqual({ stock: 5, sold: 0 });
    expect(await usesOf(couponCode)).toBe(0);
  });

  it('completes the hold once it is delivered and paid', async () => {
    const { id, orderId } = await ordered(PRICE);
    await sequelize.query(`UPDATE orders."order" SET status = 'DELIVERED' WHERE id = :orderId`, {
      replacements: { orderId },
    });
    await orderEnded('completed', orderId);
    expect(await own(id)).toMatchObject({ status: 'completed' });
  });
});

describe('the end of a hold', () => {
  it('gives the goods and the voucher back once, also when several people end it', async () => {
    const couponCode = await addVoucher();
    const { totalVnd } = await send<IHoldQuote>('reservations/quote', { productId, quantity: 1, couponCode });
    const id = await running(200_000, { couponCode, expectedTotalVnd: totalVnd });
    await moveDeadline(id, new Date(Date.now() - 1000));
    const reservations = app.get(ReservationsFacade);
    await Promise.all([reservations.followDeadlines(), act(id, 'cancel'), reservations.followDeadlines()]);
    expect((await stock())?.stock).toBe(5);
    expect(await usesOf(couponCode)).toBe(0);
  });

  it('comes with the deadline, closes the QR and keeps the deposit for a refund', async () => {
    const id = await running();
    await send(`reservations/${id}/payment-link`, { amountVnd: 100_000 });
    await moveDeadline(id, new Date(Date.now() - 1000));
    const overdue = await get<IAdminHoldView[]>('admin/reservations/expired', staff);
    expect(overdue.find((hold) => hold.id === id)).toMatchObject({
      status: 'expired',
      customer: { name: 'Trần Lan' },
    });
    expect(overdue.flatMap(({ customer }) => Object.keys(customer ?? {}))).not.toContain('isActive');
    await app.get(ReservationsFacade).followDeadlines();
    await app.get(ReservationsFacade).followDeadlines();
    const ended = await own(id);
    expect(ended).toMatchObject({ status: 'expired', isStockHeld: false, unresolvedDepositVnd: 200_000 });
    expect(ended.events.filter(({ action }) => action === 'hold_expired')).toHaveLength(1);
    expect((await stock())?.stock).toBe(5);
    expect(gateway.cancelled).toContain(gateway.created.at(-1)!.providerOrderCode);
  });

  it('is announced three days and one day before, each once for a deadline', async () => {
    const id = await running();
    const follow = () => app.get(ReservationsFacade).followDeadlines();
    const reminders = async () =>
      ((await events('reservations.DeadlineNear.v1')) as { reservationId: number; days: number }[])
        .filter(({ reservationId }) => reservationId === id)
        .map(({ days }) => days);
    await follow();
    expect(await reminders()).toEqual([]);
    const deadline = new Date(Date.now() + 2 * DAY_MS);
    await moveDeadline(id, deadline);
    await Promise.all([follow(), follow()]);
    await follow();
    expect(await reminders()).toEqual([3]);
    await moveDeadline(id, new Date(Date.now() + DAY_MS / 2));
    await follow();
    await follow();
    expect(await reminders()).toEqual([3, 1]);
  });

  it('is only asked for by a customer who paid', async () => {
    const unpaid = await create();
    expect(await send(`reservations/${unpaid.id}/cancel`, { reason: 'No need' })).toMatchObject({
      status: 'cancelled',
    });
    const id = await running();
    expect(await send(`reservations/${id}/cancel`, { reason: 'No need' })).toMatchObject({
      status: 'cancel_requested',
      isStockHeld: true,
    });
    expect((await stock())?.stock).toBe(4);
    expect(await act(id, 'cancel')).toMatchObject({ status: 'cancelled' });
    expect((await stock())?.stock).toBe(5);
  });

  it('comes with a payment the bank took back, and its reference counts once', async () => {
    const id = await running();
    const body = { amountVnd: 200_000, externalReference: newReference(), reason: 'Bank', moneyVerified: true };
    await Promise.all([1, 2].map(() => act(id, 'payment-reversals', body)));
    expect(await own(id)).toMatchObject({ status: 'cancelled', paidVnd: 0, isDisputed: true, unresolvedDepositVnd: 0 });
    expect((await stock())?.stock).toBe(5);
    expect(await act(id, 'payment-reversals', { ...body, amountVnd: 1 }, 409)).toMatchObject({
      reason: 'PAYMENT_REFERENCE_REUSED',
    });
  });
});

describe('a refund', () => {
  const ask = (id: number, amountVnd: number, status = 200) =>
    send<{ id: number; reason?: string }>(
      `reservations/${id}/refunds`,
      { amountVnd, reason: 'Back please', account },
      customer,
      status,
    );

  it('is possible for an ended hold without a dispute, up to the money that is left', async () => {
    const id = await running();
    await ask(id, 200_000, 409);
    await act(id, 'cancel');
    await act(id, 'dispute');
    await ask(id, 200_000, 409);
    await act(id, 'dispute/resolve', { legalReference: 'DECISION-1', reason: 'Settled' });
    await ask(id, 200_001, 409);
    await send(`reservations/${id}/refunds`, { amountVnd: 1, reason: 'x', account }, stranger, 404);
    const refund = await ask(id, 200_000);
    expect(await own(id)).toMatchObject({ refunds: [{ id: refund.id, status: 'requested', amountVnd: 200_000 }] });
    await ask(id, 1, 409);
  });

  it('goes back to the account that paid the QR, once', async () => {
    const { id } = await create();
    await openLink(id, 200_000);
    await payosReports([[newReference(), 200_000]]);
    const path = `admin/reservations/${id}/refund-to-source`;
    await get(path, admin, 409);
    await send(path, {}, admin, 409);
    await act(id, 'cancel');
    expect(await get(path, admin)).toMatchObject({ amountVnd: 200_000, obstacle: null });
    await get(path, adminWithoutScopes, 403);
    await send(path, {}, adminWithoutScopes, 403);
    expect(await send(path, {}, admin)).toMatchObject({ purpose: 'hold_refund', entityId: id, amountVnd: 200_000 });
    await send(path, {}, admin, 409);
    expect(await own(id)).toMatchObject({ refunds: [{ amountVnd: 200_000 }] });
  });
});

describe('who may do what', () => {
  it('shows a customer only their own holds', async () => {
    const id = await running();
    await get(`reservations/${id}`, stranger, 404);
    for (const [action, body] of [
      ['cancel', { reason: 'x' }],
      ['dispute', { reason: 'x' }],
      ['cancel-delivery', {}],
      ['payment-link', { amountVnd: 1 }],
      ['evidence', { evidenceIds: [1] }],
      ['delivery', { deliveryMethod: 'delivery', recipient }],
    ] as const)
      await send(`reservations/${id}/${action}`, body, stranger, 404);
    expect((await get<IOwnHoldView[]>('reservations', stranger)).map((hold) => hold.id)).not.toContain(id);
    await get('admin/reservations', customer, 403);
  });

  it('lets staff read a hold without its money, and change nothing', async () => {
    const id = await running();
    const seen = await get<IHoldDetailView>(`admin/reservations/${id}`, staff);
    expect(seen).toMatchObject({ id, money: null, customer: { name: 'Trần Lan' } });
    expect(seen.events.map(({ action, reason }) => [action, reason])).toEqual([
      ['requested', expect.any(String)],
      ['payment_confirmed', null],
    ]);
    expect((await get<IAdminHoldView[]>('admin/reservations', staff))[0]).toMatchObject({ id });
    const money = { amountVnd: 1, externalReference: 'FT-12345678', reason: 'x', moneyVerified: true };
    const writes = [
      ['payments', { ...money, bankEvidenceReference: 'STATEMENT-1' }],
      ['payment-reversals', money],
      ['refunds', { amountVnd: 1, reason: 'x', account }],
      ['dispute', { reason: 'x' }],
      ['dispute/resolve', { legalReference: 'DECISION-1', reason: 'x' }],
      ['confirm-delivery', {}],
      ['extend', { days: 1, reason: 'x' }],
      ['cancel', { reason: 'x' }],
    ] as const;
    for (const [action, body] of writes) await send(`admin/reservations/${id}/${action}`, body, staff, 403);
    // Money and disputes need a scope the owner gave.
    for (const [action, body] of writes.slice(0, 5))
      await send(`admin/reservations/${id}/${action}`, body, plainAdmin, 403);
    await send(`admin/reservations/${id}/extend`, { days: 1, reason: 'x' }, plainAdmin);
  });

  it('attaches only photos the customer uploaded for this', async () => {
    const { id } = await create();
    const [mine, theirs] = await Promise.all(
      [1, 2].map(async (uploader) => {
        const [file] = await rows<{ id: number }>(
          `INSERT INTO media.media_object
             (upload_id, key, purpose, original_name, mime_type, size_bytes, sha256, uploaded_by_user_id)
           VALUES (gen_random_uuid(), :key, 'reservation_payment', 'a.jpg', 'image/jpeg', 1, :key, :uploader)
           RETURNING id`,
          { key: `sha-${sequence++}`, uploader },
        );
        return file!.id;
      }),
    );
    expect(await send(`reservations/${id}/evidence`, { evidenceIds: [mine] })).toMatchObject({
      evidence: [{ id: mine }],
    });
    await send(`reservations/${id}/evidence`, { evidenceIds: [theirs] }, customer, 404);
  });
});

it('reads a hold of the old shop and takes nothing more for it', async () => {
  const id = await insertRow(sequelize, 'reservations.reservation', {
    user_id: 1,
    product_id: productId,
    product_name: 'RX-78-2',
    image_url: '/a.webp',
    quantity: 1,
    unit_price_vnd: PRICE,
    total_vnd: PRICE,
    paid_vnd: PRICE,
    status: 'fully_paid',
    request_key: `OLD-${sequence++}`,
    policy_version: 1,
    reconciliation_required: true,
    model_snapshot: '{}',
    created_at: now(),
    updated_at: now(),
  });
  expect(await own(id)).toMatchObject({
    status: 'fully_paid',
    ruleVersion: 'legacy',
    needsReconciliation: true,
    originalMerchandiseVnd: PRICE,
    acceptedTerms: null,
  });
  expect(await transfer(id, 1)).toMatchObject({ paidVnd: PRICE, money: { unallocatedVnd: 1 } });
});
