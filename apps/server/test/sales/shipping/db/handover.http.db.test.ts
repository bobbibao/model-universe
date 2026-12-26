import type { INestApplication } from '@nestjs/common';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { IActor } from '#platform/auth/actor.interface.js';
import { Meeting } from '#modules/sales/shipping/domain/meetings/meeting.entity.js';
import { addOrder as addOrderRow } from '#test/fakes/order-rows.js';
import { addProduct } from '#test/fakes/product-rows.js';
import { signedInAs } from '#test/support/fake-actor.resolver.js';
import { startApi } from '#test/support/test-apps.js';

const customer: IActor = { userId: 1, role: 'USER' };
const stranger: IActor = { userId: 2, role: 'USER' };
const staff: IActor = { userId: 8, role: 'STAFF' };
const HOUR_MS = 3_600_000;
const SHOP = { address: '1 Lê Lợi', city: 'Đà Nẵng', leadHours: 24 };
const CODE = '123456';
const inDays = (days: number) => new Date(Date.now() + days * 24 * HOUR_MS);
const wish = { date: inDays(5).toISOString().slice(0, 10), slot: '12-15', note: null } as const;

let app: INestApplication<App>;
let sequelize: Sequelize;
let productId: number;

beforeAll(async () => {
  app = await startApi();
  sequelize = app.get(Sequelize);
  await sequelize.query(`INSERT INTO identity."user"
      (id, email, password_hash, first_name, last_name, created_at, updated_at)
    SELECT id, id || '@test.example', '-', 'Test', 'User', now(), now() FROM unnest(ARRAY[1, 2, 8]) id`);
});
afterAll(() => app.close());
beforeEach(async () => {
  await sequelize.query('TRUNCATE outbox.messages');
  productId = await addProduct(sequelize, { stock: 3, sold: 2 });
});

/** 200,000 of 1,000,000 VND is paid. */
const addOrder = async (columns: Readonly<Record<string, unknown>> = {}) => {
  const meeting = Meeting.request(wish, SHOP, customer.userId, new Date()).props;
  const { id } = await addOrderRow(sequelize, [productId], {
    fulfillment_method: 'DIRECT_MEETING',
    prepaid_vnd: 200_000,
    meeting: JSON.stringify(meeting),
    handover_code: CODE,
    ...columns,
  });
  return id;
};
const post = async (path: string, body: object, status = 204, actor = staff) => {
  const response = await request(app.getHttpServer()).post(`/api/v1/${path}`).set(signedInAs(actor)).send(body);
  expect(response.status, JSON.stringify(response.body)).toBe(status);
  return response.body as { readonly reason?: string };
};
const confirm = (id: number, status?: number) =>
  post(`admin/orders/${id}/meeting/confirm`, { address: SHOP.address, at: inDays(2).toISOString() }, status);
const handOver = (id: number, change: object = {}, status?: number) =>
  post(
    `admin/orders/${id}/handover`,
    { handoverCode: CODE, itemsChecked: true, amountVnd: 800_000, moneyVerified: true, ...change },
    status,
  );
const select = <T extends object>(sql: string, id: number) =>
  sequelize.query<T>(sql, { type: QueryTypes.SELECT, replacements: { id } });
const orderOf = async (id: number) =>
  (
    await select<object>(
      `SELECT status, payment_status, meeting->>'status' AS meeting FROM orders."order" WHERE id = :id`,
      id,
    )
  )[0];
const collections = (id: number) =>
  select<object>(`SELECT amount_vnd, external_reference, reason FROM payments.order_receipt WHERE order_id = :id`, id);
const events = async () =>
  (await select<{ topic: string }>('SELECT topic FROM outbox.messages ORDER BY seq', 0)).map(({ topic }) => topic);

describe('another time', () => {
  it('is asked for by the customer of the order and confirmed by the shop', async () => {
    const id = await addOrder();
    await post(`orders/${id}/meeting-change`, wish, 404, stranger);
    await post(`orders/${id}/meeting-change`, { ...wish, slot: '03-06' }, 400, customer);
    const today = { ...wish, date: new Date().toISOString().slice(0, 10) };
    expect(await post(`orders/${id}/meeting-change`, today, 400, customer)).toMatchObject({
      reason: 'MEETING_INVALID',
    });
    await post(`orders/${id}/meeting-change`, wish, 204, customer);
    expect(await orderOf(id)).toMatchObject({ meeting: 'CHANGE_REQUESTED' });
    await post(`admin/orders/${id}/meeting/confirm`, { address: SHOP.address, at: 'later' }, 400);
    await confirm(id);
    expect(await orderOf(id)).toMatchObject({ meeting: 'APPOINTMENT_CONFIRMED' });
    await post(`admin/orders/${id}/meeting/not-held`, { reason: 'Khách không đến' });
    expect(await orderOf(id)).toMatchObject({ status: 'PROCESSING', meeting: 'NOT_HELD' });
    expect(await events()).toEqual(['shipping.MeetingChangeRequested.v1', 'shipping.MeetingConfirmed.v1']);
  });

  it.each([
    ['PREPAYMENT_REQUIRED', { prepaid_vnd: 0 }],
    ['ORDER_NOT_PROCESSING', { status: 'CANCELLED' }],
    ['NOT_A_MEETING', { fulfillment_method: 'COURIER_COD' }],
  ])('is not confirmed: %s', async (reason, columns) => {
    expect(await confirm(await addOrder(columns), 409)).toMatchObject({ reason });
  });

  it('is for staff to confirm', async () => {
    const id = await addOrder();
    for (const path of ['meeting/confirm', 'meeting/not-held', 'handover'])
      await post(`admin/orders/${id}/${path}`, {}, 403, customer);
  });
});

describe('the handover', () => {
  it('delivers the order and books the cash of the balance', async () => {
    const id = await addOrder();
    expect(await handOver(id, {}, 409)).toMatchObject({ reason: 'MEETING_NOT_CONFIRMED' });
    await confirm(id);
    await handOver(id, { itemsChecked: false }, 400);
    await handOver(id, { moneyVerified: false }, 400);
    expect(await handOver(id, { handoverCode: '654321' }, 409)).toMatchObject({ reason: 'HANDOVER_CODE' });
    for (const amountVnd of [null, 799_999, 800_001])
      expect(await handOver(id, { amountVnd }, 409)).toMatchObject({ reason: 'BALANCE_REQUIRED' });
    expect(await orderOf(id)).toMatchObject({ status: 'PROCESSING', payment_status: 'PENDING' });

    await sequelize.query('TRUNCATE outbox.messages');
    await handOver(id);
    expect(await orderOf(id)).toEqual({ status: 'DELIVERED', payment_status: 'PAID', meeting: 'COMPLETED' });
    expect(await collections(id)).toEqual([
      { amount_vnd: 800_000, external_reference: `CASH-MU${id}-HANDOVER`, reason: 'In-person handover (cash)' },
    ]);
    expect((await events()).toSorted()).toEqual([
      'orders.OrderCompleted.v1',
      'orders.OrderDelivered.v1',
      'orders.OrderShipped.v1',
      'payments.PaymentConfirmed.v1',
      'shipping.OrderHandedOver.v1',
    ]);
    await handOver(id, {}, 409);
  });

  it('happens once for two people who press the button', async () => {
    const id = await addOrder();
    await confirm(id);
    const body = { handoverCode: CODE, itemsChecked: true, amountVnd: 800_000, moneyVerified: true };
    const answers = await Promise.all(
      [1, 2].map(() =>
        request(app.getHttpServer()).post(`/api/v1/admin/orders/${id}/handover`).set(signedInAs(staff)).send(body),
      ),
    );
    expect(answers.map(({ status }) => status).toSorted()).toEqual([204, 409]);
    expect(await collections(id)).toHaveLength(1);
  });

  it('takes a transfer with its own bank reference, which counts for one order', async () => {
    const [first, second] = [await addOrder(), await addOrder()];
    await confirm(first);
    await confirm(second);
    const transfer = { paymentMethod: 'transfer', externalReference: 'ft-20261224' };
    expect(await handOver(first, { paymentMethod: 'transfer' }, 400)).toMatchObject({ reason: 'REFERENCE_REQUIRED' });
    await handOver(first, transfer);
    expect(await collections(first)).toMatchObject([{ external_reference: 'FT-20261224' }]);
    await handOver(second, transfer, 409);
    // Not even the goods left.
    expect(await orderOf(second)).toEqual({
      status: 'PROCESSING',
      payment_status: 'PENDING',
      meeting: 'APPOINTMENT_CONFIRMED',
    });
  });

  it('asks for no money when everything is paid', async () => {
    const id = await addOrder({
      prepaid_vnd: 1_000_000,
      payment_status: 'PAID',
      requires_collection_confirmation: false,
    });
    await confirm(id);
    // Paid by QR while staff counted cash: the cash is not due and must not disappear.
    expect(await handOver(id, {}, 409)).toMatchObject({ reason: 'BALANCE_REQUIRED' });
    await handOver(id, { amountVnd: null, moneyVerified: false });
    expect(await orderOf(id)).toMatchObject({ status: 'DELIVERED', payment_status: 'PAID' });
    expect(await collections(id)).toEqual([]);
  });
});
