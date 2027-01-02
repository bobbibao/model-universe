import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { IAdminReturnView, IReturnOptionsView } from '#modules/sales/returns/application/queries/return.view.js';
import type { IActor } from '#platform/auth/actor.interface.js';
import { addOrder } from '#test/fakes/order-rows.js';
import { addProduct } from '#test/fakes/product-rows.js';
import { signedInAs } from '#test/support/fake-actor.resolver.js';
import { insertRow } from '#test/support/insert-row.js';
import { startApi } from '#test/support/test-apps.js';

const customer: IActor = { userId: 1, role: 'USER' };
const stranger: IActor = { userId: 2, role: 'USER' };
const staff: IActor = { userId: 8, role: 'STAFF' };
const admin: IActor = { userId: 9, role: 'ADMIN' };
const PAID_VND = 900_000;

let app: INestApplication<App>;
let sequelize: Sequelize;
let productId: number;
beforeAll(async () => {
  app = await startApi();
  sequelize = app.get(Sequelize);
  await sequelize.query(`INSERT INTO identity."user"
      (id, email, password_hash, first_name, last_name, created_at, updated_at)
    SELECT id, id || '@test.example', '-', 'Test', 'User', now(), now() FROM unnest(ARRAY[1, 2, 8, 9]) id`);
});
afterAll(() => app.close());
beforeEach(async () => {
  await sequelize.query('TRUNCATE outbox.messages');
  productId = await addProduct(sequelize, { stock: 3, sold: 2 });
});

const select = <T extends object>(sql: string, replacements: Record<string, unknown> = {}) =>
  sequelize.query<T>(sql, { type: QueryTypes.SELECT, replacements });
type Answer = IAdminReturnView & IReturnOptionsView & { readonly reason?: string };
const send = async (
  method: 'get' | 'post' | 'put',
  path: string,
  actor: IActor | null,
  status: number,
  body: object = {},
): Promise<Answer> => {
  const sent = request(app.getHttpServer())[method](`/api/v1/${path}`);
  if (actor) sent.set(signedInAs(actor));
  const response = await (method === 'get' ? sent : sent.send(body));
  expect(response.status, JSON.stringify(response.body)).toBe(status);
  return response.body as Answer;
};

/** Delivered and paid: one unit of 1,000,000 VND, less 100,000, and 30,000 for the shipping. */
const sell = (columns: object = {}, products = [productId]) =>
  addOrder(sequelize, products, {
    status: 'DELIVERED',
    payment_status: 'PAID',
    discount_vnd: 100_000,
    shipping_fee_vnd: 30_000,
    delivered_at: new Date(),
    ...columns,
  });
const addFile = (mimeType = 'video/mp4', userId = customer.userId, purpose = 'return') =>
  insertRow(sequelize, 'media.media_object', {
    uploaded_by_user_id: userId,
    purpose,
    upload_id: randomUUID(),
    key: randomUUID(),
    original_name: 'unboxing',
    mime_type: mimeType,
    size_bytes: 100,
    sha256: randomUUID(),
  });
const wishFor = async ({ id, lineIds }: Awaited<ReturnType<typeof sell>>, evidenceIds?: number[]) => ({
  orderId: id,
  lines: lineIds.map((orderItemId) => ({ orderItemId, quantity: 1, reason: 'defective' })),
  note: 'The arm is loose',
  evidenceIds: evidenceIds ?? [await addFile()],
});
const askReturn = async (order?: Awaited<ReturnType<typeof sell>>) =>
  send('post', 'returns', customer, 201, await wishFor(order ?? (await sell())));
const confirm = (id: number, status = 200) => send('post', `admin/returns/${id}/confirmation`, admin, status);
/** With the code of the shop, so that goods and offers can follow. */
const openReturn = async (order?: Awaited<ReturnType<typeof sell>>) => confirm((await askReturn(order)).id);
const offer = (id: number, terms: object, status = 200, expectedVersion = 0) =>
  send('post', `admin/returns/${id}/resolution`, admin, status, { expectedVersion, details: 'As agreed', ...terms });
const answer = (id: number, decision: string, status = 200, more: object = {}) =>
  send('post', `returns/${id}/decision`, customer, status, { expectedVersion: 1, decision, ...more });
const newReference = () => `FT-${randomUUID()}`.toUpperCase();
const fulfill = (id: number, more: object = {}, status = 200) =>
  send('post', `admin/returns/${id}/resolution/fulfill`, admin, status, {
    expectedVersion: 1,
    externalReference: 'GHN-123',
    details: 'Done',
    ...more,
  });
const refundSale = (orderId: number, more: object = {}, status = 200) =>
  send('post', `admin/orders/${orderId}/sale-refunds`, admin, status, {
    externalReference: newReference(),
    merchandiseVnd: 100_000,
    reason: 'Goodwill',
    isMoneyVerified: true,
    ...more,
  });
const refundsOf = (orderId: number) =>
  select<object>(
    `SELECT merchandise_vnd, shipping_vnd, line_refunds, actor_user_id FROM payments.order_refund
      WHERE order_id = :orderId ORDER BY id`,
    { orderId },
  );
const shelf = async (id = productId) =>
  (await select<object>('SELECT stock, sold FROM products.product WHERE id = :id', { id }))[0];
const events = async () =>
  (await select<{ topic: string }>('SELECT topic FROM outbox.messages ORDER BY seq')).map(({ topic }) => topic);

describe('access', () => {
  it('is for the customer of the order; staff read, and only an admin changes', async () => {
    const order = await sell();
    const { id, lines } = await openReturn(order);
    await send('get', `returns/${id}`, null, 401);
    await send('get', `returns/${id}`, stranger, 404);
    await send('get', `returns/orders/${order.id}`, stranger, 404);
    await send('post', 'returns', stranger, 404, await wishFor(order));
    await send('post', `returns/${id}/decision`, stranger, 404, { expectedVersion: 7, decision: 'accepted' });
    await send('get', 'admin/returns', customer, 403);
    await send('get', 'admin/returns', staff, 200);
    const changes = [
      ['post', 'admin/returns'],
      ['post', `admin/returns/${id}/confirmation`],
      ['post', `admin/returns/${id}/evidence-request`],
      ['put', `admin/returns/${id}/intake`],
      ['put', `admin/returns/${id}/items/${lines[0]!.id}/restock`],
      ['post', `admin/returns/${id}/resolution`],
      ['post', `admin/returns/${id}/resolution/fulfill`],
      ['get', `admin/orders/${order.id}/sale-refunds`],
      ['post', `admin/orders/${order.id}/sale-refunds`],
    ] as const;
    for (const [method, path] of changes) {
      await send(method, path, null, 401);
      await send(method, path, customer, 403);
      await send(method, path, staff, 403);
    }
  });

  it('shows staff the case without the work on its money', async () => {
    const { id } = await openReturn();
    await offer(id, { outcome: 'partial_refund', refundVnd: 50_000 });
    await answer(id, 'accepted');
    await fulfill(id, { externalReference: newReference(), isMoneyVerified: true });
    const seen = await send('get', `admin/returns/${id}`, staff, 200);
    expect(seen).toMatchObject({
      refundLimits: null,
      resolutionStatus: 'resolved',
      customer: { email: '1@test.example' },
    });
    expect(seen.events.map(({ action, fulfillment }) => [action, fulfillment])).toEqual([
      ['confirmed', null],
      ['offered', null],
      ['accepted', null],
      ['resolved', null],
    ]);
    const full = await send('get', `admin/returns/${id}`, admin, 200);
    expect(full.refundLimits).toEqual({ orderVnd: PAID_VND, lines: [{ lineId: full.lines[0]!.id, maxVnd: PAID_VND }] });
    expect(full.events[3]?.fulfillment).toMatchObject({ details: 'Done' });
  });
});

describe('asking for a return', () => {
  it('needs a delivered order, its days, and a video of the parcel', async () => {
    const shipped = await sell({ status: 'SHIPPED', delivered_at: null });
    const late = await sell({ delivered_at: new Date(Date.now() - 25 * 3_600_000), return_window_hours: 24 });
    expect(await send('post', 'returns', customer, 409, await wishFor(shipped))).toMatchObject({
      reason: 'RETURN_NOT_DELIVERED',
    });
    expect(await send('post', 'returns', customer, 409, await wishFor(late))).toMatchObject({
      reason: 'RETURN_TOO_LATE',
    });
    expect(await send('get', `returns/orders/${late.id}`, customer, 200)).toMatchObject({ refusal: 'window_ended' });
    // Sold while the shop still gave 30 days.
    const older = await sell({ delivered_at: new Date(Date.now() - 25 * 3_600_000) });
    expect(await send('get', `returns/orders/${older.id}`, customer, 200)).toMatchObject({ refusal: null });

    const order = await sell();
    for (const files of [[], [await addFile('image/webp')]])
      expect(await send('post', 'returns', customer, 400, await wishFor(order, files))).toMatchObject({
        reason: 'RETURN_VIDEO_REQUIRED',
      });
    const foreign = [await addFile('video/mp4', stranger.userId), await addFile('video/mp4', 1, 'buyback')];
    for (const file of foreign) await send('post', 'returns', customer, 404, await wishFor(order, [file]));
    expect(await send('get', `returns/orders/${order.id}`, customer, 200)).toMatchObject({
      refusal: null,
      lines: [{ orderItemId: order.lineIds[0], returnable: 1 }],
      returns: [],
    });
    expect(await events()).toEqual([]);
  });

  it('claims the same goods once, even when it arrives twice at once', async () => {
    const order = await sell();
    const wishes = await Promise.all([wishFor(order), wishFor(order)]);
    const sent = await Promise.all(
      wishes.map((wish) => request(app.getHttpServer()).post('/api/v1/returns').set(signedInAs(customer)).send(wish)),
    );
    expect(sent.map(({ status }) => status).sort()).toEqual([201, 400]);
    const { lines, returns } = await send('get', `returns/orders/${order.id}`, customer, 200);
    expect(lines).toEqual([{ orderItemId: order.lineIds[0], returnable: 0 }]);
    await send('put', `admin/returns/${returns[0]!.id}/intake`, admin, 200, { decision: 'REJECTED', note: 'Used' });
    expect((await send('get', `returns/orders/${order.id}`, customer, 200)).lines[0]?.returnable).toBe(1);
    expect(await events()).toEqual(['returns.ReturnRequested.v1', 'returns.ReturnRejected.v1']);
    expect(await select('SELECT payload FROM outbox.messages ORDER BY seq LIMIT 1')).toMatchObject([
      { payload: { items: [{ productName: expect.stringMatching(/./) as string, quantity: 1 }] } },
    ]);
  });

  it('shows the order among the returns of the customer until the shop looked at it', async () => {
    const actor: IActor = { userId: 2, role: 'USER' };
    const order = await sell({ user_id: 2 });
    const wish = await wishFor(order, [await addFile('video/mp4', 2)]);
    const { id } = await send('post', 'returns', actor, 201, wish);
    const tab = async () =>
      ((await send('get', 'orders?tab=returns', actor, 200)) as unknown as { items: { id: number }[] }).items.map(
        (listed) => listed.id,
      );
    const counts = async () => (await send('get', 'orders/summary', actor, 200)) as unknown as { returns: number };
    expect(await tab()).toEqual([order.id]);
    expect(await counts()).toMatchObject({ returns: 1 });
    await send('put', `admin/returns/${id}/intake`, admin, 200, { decision: 'REJECTED', note: 'Used' });
    expect(await tab()).toEqual([order.id]);
    expect(await counts()).toMatchObject({ returns: 0 });
  });
});

describe('a complaint', () => {
  const ask = (id: number, status = 200) =>
    send('post', `admin/returns/${id}/evidence-request`, admin, status, { note: 'Film the arm again' });
  const add = async (id: number, status = 200, actor = customer) =>
    send('post', `returns/${id}/evidence`, actor, status, {
      evidenceIds: [await addFile('image/webp', actor.userId)],
      note: 'Here it is',
    });
  const list = async (query: string) =>
    ((await send('get', `admin/returns?${query}`, admin, 200)) as unknown as { items: IAdminReturnView[] }).items.map(
      ({ id, stage }) => [id, stage] as const,
    );

  it('gets its code when the shop confirms it, and no offer before', async () => {
    const { id, code, stage } = await askReturn();
    expect({ code, stage }).toEqual({ code: null, stage: 'waiting' });
    expect(await offer(id, { outcome: 'repair' }, 409)).toMatchObject({ reason: 'NOT_CONFIRMED' });
    const answers = await Promise.all(
      [1, 2].map(() =>
        request(app.getHttpServer()).post(`/api/v1/admin/returns/${id}/confirmation`).set(signedInAs(admin)),
      ),
    );
    expect(answers.map(({ status }) => status).sort()).toEqual([200, 409]);
    const seen = await send('get', `returns/${id}`, customer, 200);
    expect(seen).toMatchObject({ code: `KN${id}`, stage: 'confirmed', events: [{ action: 'confirmed', version: 0 }] });
    expect(await events()).toEqual(['returns.ReturnRequested.v1', 'returns.ComplaintConfirmed.v1']);
  });

  it('asks the customer for more, who has a day to answer', async () => {
    const { id } = await askReturn();
    expect(await add(id, 409)).toMatchObject({ reason: 'NO_EVIDENCE_REQUEST' });
    expect(await ask(id)).toMatchObject({ stage: 'evidence', evidenceRequest: { note: 'Film the arm again' } });
    expect(
      await send('put', `admin/returns/${id}/intake`, admin, 409, { decision: 'REJECTED', note: 'No' }),
    ).toMatchObject({ reason: 'EVIDENCE_PENDING' });
    await add(id, 404, stranger);
    const added = await add(id);
    expect(added).toMatchObject({ stage: 'waiting', evidenceRequest: null });
    expect(added.evidence).toHaveLength(2);
    expect(added.events.map(({ action, note }) => [action, note])).toEqual([
      ['evidence_requested', 'Film the arm again'],
      ['evidence_added', 'Here it is'],
    ]);

    await ask(id);
    await sequelize.query('UPDATE returns.return_request SET evidence_due_at = now() WHERE id = :id', {
      replacements: { id },
    });
    expect(await add(id, 409)).toMatchObject({ reason: 'EVIDENCE_TOO_LATE' });
    await send('put', `admin/returns/${id}/intake`, admin, 200, { decision: 'REJECTED', note: 'Nothing to see' });
    expect(await events()).toEqual([
      'returns.ReturnRequested.v1',
      'returns.EvidenceRequested.v1',
      'returns.EvidenceAdded.v1',
      'returns.EvidenceRequested.v1',
      'returns.ReturnRejected.v1',
    ]);
  });

  it('is opened by the shop after the time on the site, with its code at once', async () => {
    const late = await sell({ delivered_at: new Date(Date.now() - 90 * 3_600_000), return_window_hours: 24 });
    const { evidenceIds, ...wish } = await wishFor(late);
    const open = (status: number, more: object = {}) =>
      send('post', 'admin/returns', admin, status, { ...wish, note: 'Told us on Zalo', ...more });
    await open(404, { evidenceIds });
    await open(400, { note: ' ' });
    const photo = await addFile('image/webp', admin.userId);
    const opened = await open(201, { evidenceIds: [photo] });
    expect(opened).toMatchObject({ stage: 'confirmed', isOpenedByShop: true, customerNote: 'Told us on Zalo' });
    expect(opened).toMatchObject({ code: `KN${opened.id}`, evidence: [{ id: photo }], customer: { id: 1 } });
    await open(400);
    expect(await send('get', `returns/${opened.id}`, customer, 200)).toMatchObject({ code: `KN${opened.id}` });
    await offer(opened.id, { outcome: 'repair' });
    await answer(opened.id, 'accepted');

    await open(409, await wishFor(await sell({ status: 'SHIPPED', delivered_at: null }), []));
    expect(await open(409, await wishFor(await sell({ user_id: null }), []))).toMatchObject({
      reason: 'ORDER_WITHOUT_ACCOUNT',
    });
  });

  it('is found by its code or its order, and by whose turn it is', async () => {
    await sequelize.query('TRUNCATE returns.return_request, returns.return_event CASCADE');
    const order = await sell();
    const waiting = await askReturn(order);
    const asked = await askReturn();
    await ask(asked.id);
    const offered = await openReturn();
    await offer(offered.id, { outcome: 'repair' });
    const settled = await openReturn();
    await offer(settled.id, { outcome: 'repair' });
    await answer(settled.id, 'accepted');
    expect(await list('turn=shop')).toEqual([
      [settled.id, 'accepted'],
      [waiting.id, 'waiting'],
    ]);
    await fulfill(settled.id, { isHandoverVerified: true });
    expect(await list('turn=shop')).toEqual([[waiting.id, 'waiting']]);
    expect(await list('turn=customer')).toEqual([
      [offered.id, 'offered'],
      [asked.id, 'evidence'],
    ]);
    expect(await list('turn=nobody')).toEqual([[settled.id, 'resolved']]);
    expect((await list('')).map(([id]) => id)).toEqual([waiting.id, offered.id, asked.id, settled.id]);
    expect(await list(`q=kn${settled.id}`)).toEqual([[settled.id, 'resolved']]);
    expect(await list(`q=MU${order.id}`)).toEqual([[waiting.id, 'waiting']]);
    expect(await list(`q=%23${waiting.id}`)).toContainEqual([waiting.id, 'waiting']);
    expect(await list('q=Gundam')).toEqual([]);
    expect(await list('q=9999999999')).toEqual([]);
  });
});

describe('the goods', () => {
  const receive = (id: number, lineId: number, more: object = {}, status = 200) =>
    send('put', `admin/returns/${id}/intake`, admin, status, {
      decision: 'RECEIVED',
      findings: [{ lineId, condition: 'open_box', refundAmountVnd: PAID_VND, ...more }],
    });

  it('go back on the shelf once, after an admin saw them', async () => {
    const { id, lines } = await openReturn();
    const lineId = lines[0]!.id;
    const restock = () =>
      request(app.getHttpServer()).put(`/api/v1/admin/returns/${id}/items/${lineId}/restock`).set(signedInAs(admin));
    expect((await restock()).body).toMatchObject({ reason: 'RETURN_NOT_RECEIVED' });
    expect(await receive(id, lineId, { refundAmountVnd: PAID_VND + 1 }, 400)).toMatchObject({
      reason: 'REFUND_TOO_HIGH',
    });
    expect(await receive(id, lineId)).toMatchObject({ status: 'RECEIVED', lines: [{ refundAmountVnd: PAID_VND }] });
    expect(await shelf()).toEqual({ stock: 3, sold: 2 });
    expect((await Promise.all([restock(), restock()])).map(({ status }) => status).sort()).toEqual([200, 409]);
    expect(await shelf()).toEqual({ stock: 4, sold: 2 });
    const [entry] = await select<object>(
      `SELECT actor_user_id, diff FROM audit.audit_event WHERE action = 'returns.restock' ORDER BY id DESC LIMIT 1`,
    );
    expect(entry).toMatchObject({ actor_user_id: admin.userId, diff: { lineId, quantity: 1 } });
    expect(await receive(id, lineId, {}, 409)).toMatchObject({ reason: 'ALREADY_REVIEWED' });
  });

  it('stay away when they are damaged, and join the product that took the place of theirs', async () => {
    const damaged = await openReturn();
    await receive(damaged.id, damaged.lines[0]!.id, { condition: 'damaged' });
    await send('put', `admin/returns/${damaged.id}/items/${damaged.lines[0]!.id}/restock`, admin, 409);

    const merged = await addProduct(sequelize, { stock: 0, catalog_canonical_id: productId, is_archived: true });
    const { id, lines } = await openReturn(await sell({}, [merged]));
    await receive(id, lines[0]!.id);
    await send('put', `admin/returns/${id}/items/${lines[0]!.id}/restock`, admin, 200);
    expect(await shelf()).toMatchObject({ stock: 4 });
    expect(await shelf(merged)).toMatchObject({ stock: 0 });
  });
});

describe('a replacement', () => {
  it('leaves the shelf when the customer accepts, and counts as sold once it was handed over', async () => {
    const { id } = await openReturn();
    await offer(id, { outcome: 'exchange', productId, quantity: 4 }, 409);
    const offered = await offer(id, { outcome: 'exchange', productId, quantity: 2 });
    expect(offered).toMatchObject({
      resolutionVersion: 1,
      resolutionTerms: { replacement: { productId, quantity: 2 } },
    });
    expect(await offer(id, { outcome: 'repair' }, 409)).toMatchObject({ reason: 'VERSION_CONFLICT' });
    expect(await fulfill(id, { isHandoverVerified: true }, 409)).toMatchObject({ reason: 'OFFER_NOT_ACCEPTED' });
    expect(await shelf()).toEqual({ stock: 3, sold: 2 });
    await Promise.all([answer(id, 'accepted'), answer(id, 'accepted')]);
    expect(await shelf()).toEqual({ stock: 1, sold: 2 });
    expect(await fulfill(id, {}, 400)).toMatchObject({ reason: 'HANDOVER_NOT_VERIFIED' });
    await fulfill(id, { isHandoverVerified: true });
    await fulfill(id, { isHandoverVerified: true });
    expect(await fulfill(id, { isHandoverVerified: true, externalReference: 'GHN-9' }, 409)).toMatchObject({
      reason: 'ALREADY_RESOLVED',
    });
    expect(await shelf()).toEqual({ stock: 1, sold: 4 });
    expect(await events()).toEqual([
      'returns.ReturnRequested.v1',
      'returns.ComplaintConfirmed.v1',
      'returns.SupportOffered.v1',
      'returns.SupportAnswered.v1',
      'returns.SupportCompleted.v1',
    ]);
  });

  it('is not taken when it changed since the offer or is gone', async () => {
    const { id } = await openReturn();
    await offer(id, { outcome: 'parts', productId, quantity: 1 });
    await sequelize.query('UPDATE products.product SET defects = :defects WHERE id = :productId', {
      replacements: { productId, defects: '["scratch"]' },
    });
    expect(await answer(id, 'accepted', 409)).toMatchObject({ reason: 'REPLACEMENT_CHANGED' });
    await sequelize.query('UPDATE products.product SET stock = 0 WHERE id = :productId', {
      replacements: { productId },
    });
    expect(await answer(id, 'accepted', 409)).toMatchObject({ reason: 'REPLACEMENT_UNAVAILABLE' });
    const { events: steps } = await answer(id, 'rejected', 200, { note: 'Another one, please' });
    expect(steps.at(-1)).toMatchObject({ action: 'rejected', note: 'Another one, please' });
  });
});

describe('money that goes back', () => {
  it('is booked once for an agreed refund, with a transfer nobody used before', async () => {
    const order = await sell();
    const { id } = await openReturn(order);
    await offer(id, { outcome: 'partial_refund', refundVnd: PAID_VND + 1 }, 400);
    await offer(id, { outcome: 'full_refund', refundVnd: PAID_VND });
    await answer(id, 'accepted');
    const done = { externalReference: newReference(), isMoneyVerified: true };
    expect(await fulfill(id, { ...done, isMoneyVerified: false }, 400)).toMatchObject({ reason: 'MONEY_NOT_VERIFIED' });
    expect(await fulfill(id, { ...done, externalReference: 'cash' }, 400)).toMatchObject({
      reason: 'REFERENCE_INVALID',
    });
    await Promise.all([fulfill(id, done), fulfill(id, done)]);
    expect(await refundsOf(order.id)).toEqual([
      { merchandise_vnd: PAID_VND, shipping_vnd: 0, line_refunds: null, actor_user_id: admin.userId },
    ]);
    expect(await events()).toEqual([
      'returns.ReturnRequested.v1',
      'returns.ComplaintConfirmed.v1',
      'returns.SupportOffered.v1',
      'returns.SupportAnswered.v1',
      'returns.SaleRefunded.v1',
      'returns.SupportCompleted.v1',
    ]);
    // Nothing is left to give back, and the transfer belongs to this order.
    await refundSale(order.id, { merchandiseVnd: 1 }, 400);
    const other = await sell();
    expect(await refundSale(other.id, { externalReference: done.externalReference }, 409)).toMatchObject({
      reason: 'PAYMENT_REFERENCE_REUSED',
    });
  });

  it('settles only one return with a refund that was booked before', async () => {
    const order = await sell({ subtotal_vnd: 2_000_000 }, [productId, await addProduct(sequelize)]);
    const externalReference = newReference();
    await refundSale(order.id, { externalReference });
    const settle = async (lineId: number, status: number) => {
      const { id } = await openReturn({ id: order.id, lineIds: [lineId] });
      await offer(id, { outcome: 'compensation', refundVnd: 100_000 });
      await answer(id, 'accepted');
      return fulfill(id, { externalReference, isMoneyVerified: true }, status);
    };
    await settle(order.lineIds[0]!, 200);
    expect(await settle(order.lineIds[1]!, 409)).toMatchObject({ reason: 'PAYMENT_REFERENCE_REUSED' });
    expect(await refundsOf(order.id)).toHaveLength(1);
  });

  it('is recorded by an admin without a return, up to what was paid', async () => {
    const order = await sell();
    const same = { externalReference: newReference(), merchandiseVnd: 400_000, shippingVnd: 30_000 };
    await Promise.all([refundSale(order.id, same), refundSale(order.id, same)]);
    const path = `admin/orders/${order.id}/sale-refunds`;
    expect(await send('get', path, admin, 200)).toMatchObject({
      refunds: [same],
      left: { merchandiseVnd: 500_000, shippingVnd: 0 },
    });
    expect(await refundSale(order.id, { ...same, merchandiseVnd: 1 }, 409)).toMatchObject({
      reason: 'PAYMENT_REFERENCE_REUSED',
    });
    await refundSale(order.id, { merchandiseVnd: 0, shippingVnd: 1 }, 400);
    await refundSale(order.id, { merchandiseVnd: 500_001 }, 400);
    await refundSale(order.id, { merchandiseVnd: 0 }, 400);
    await refundSale(order.id, { isMoneyVerified: false }, 400);
    const unpaid = await sell({ payment_status: 'PENDING' });
    expect(await refundSale(unpaid.id, {}, 409)).toMatchObject({ reason: 'ORDER_NOT_PAID' });
    await refundSale(2_000_000_000, {}, 404);
  });

  it('names the goods when one of them came from a pawn', async () => {
    const order = await sell();
    await sequelize.query(
      `INSERT INTO trade_in.pawn_contract
         (user_id, product_id, status, request_key, request_digest, asset, created_at, updated_at)
       VALUES (2, :productId, 'disposed', :key, '-', '{}', now(), now())`,
      { replacements: { productId, key: randomUUID() } },
    );
    expect(await refundSale(order.id, {}, 400)).toMatchObject({ reason: 'REFUND_NOT_ALLOCATED' });
    const lineRefunds = [{ orderItemId: order.lineIds[0], merchandiseVnd: 100_000 }];
    await refundSale(order.id, { lineRefunds });
    const { id } = await openReturn(order);
    await offer(id, { outcome: 'partial_refund', refundVnd: 800_001 });
    await answer(id, 'accepted');
    const done = { externalReference: newReference(), isMoneyVerified: true };
    expect(await fulfill(id, done, 409)).toMatchObject({ reason: 'REFUND_TOO_HIGH' });

    const second = await sell();
    const settled = await openReturn(second);
    await offer(settled.id, { outcome: 'partial_refund', refundVnd: 200_000 });
    await answer(settled.id, 'accepted');
    await fulfill(settled.id, done);
    expect(await refundsOf(second.id)).toMatchObject([
      { line_refunds: [{ orderItemId: second.lineIds[0], merchandiseVnd: 200_000 }] },
    ]);
  });
});
