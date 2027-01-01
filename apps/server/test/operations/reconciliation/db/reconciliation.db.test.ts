import { randomUUID } from 'node:crypto';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { type IStockCause, StockFacade } from '#modules/catalog/inventory/index.js';
import { ReconciliationFacade } from '#modules/operations/reconciliation/index.js';
import { addOrder } from '#test/fakes/order-rows.js';
import { addProduct } from '#test/fakes/product-rows.js';
import { signedInAs } from '#test/support/fake-actor.resolver.js';
import { insertRow } from '#test/support/insert-row.js';
import { startApi } from '#test/support/test-apps.js';

let app: Awaited<ReturnType<typeof startApi>>;
let sequelize: Sequelize;
let stock: StockFacade;
let productId: number;
beforeAll(async () => {
  app = await startApi();
  sequelize = app.get(Sequelize);
  stock = app.get(StockFacade);
  await sequelize.query(
    `INSERT INTO identity."user" (id, email, password_hash, first_name, last_name, created_at, updated_at)
     SELECT id, id || '@test.example', '-', 'Bảo', 'Lê', now(), now() FROM unnest(ARRAY[1, 9]) AS id`,
  );
});
afterAll(() => app.close());
beforeEach(async () => {
  await sequelize.query(
    `TRUNCATE orders."order", reservations.reservation, payments.payment_link, payments.order_prepayment,
              payments.order_receipt, refunds.money_operation, inventory.stock_movement, products.product CASCADE`,
  );
  productId = await addProduct(sequelize);
  // The ledger of the stock has started.
  await take({ type: 'support_case', id: 1 });
});

const http = () => request(app.getHttpServer()).get('/api/v1/admin/finance/differences');
const differences = async () => {
  const answer = await http().set(signedInAs({ userId: 9, role: 'ADMIN' }));
  expect(answer.status).toBe(200);
  return answer.body as object[];
};
const move = (way: 'take' | 'giveBack', cause: IStockCause) =>
  app.get<IUnitOfWork>(UNIT_OF_WORK).run((transaction) => stock[way]([{ productId, quantity: 1 }], cause, transaction));
const take = (cause: IStockCause) => move('take', cause);
const giveBack = (cause: IStockCause) => move('giveBack', cause);

/** An order that took its goods. */
const order = async (columns: object = {}) => {
  const { id } = await addOrder(sequelize, [productId], { ...columns });
  await take({ type: 'order', id });
  return id;
};
const entry = (orderId: number, kind: string, amountVnd: number, reference: string = randomUUID()) =>
  insertRow(sequelize, 'payments.order_prepayment', {
    order_id: orderId,
    kind,
    amount_vnd: amountVnd,
    external_reference: reference,
    reason: '-',
  });
const collect = (orderId: number, amountVnd: number) =>
  insertRow(sequelize, 'payments.order_receipt', {
    order_id: orderId,
    amount_vnd: amountVnd,
    external_reference: randomUUID(),
    actor_user_id: 9,
    reason: '-',
  });
const hold = (columns: object = {}) =>
  insertRow(sequelize, 'reservations.reservation', {
    user_id: 1,
    product_id: productId,
    product_name: 'RX-78-2',
    image_url: '/a.webp',
    quantity: 1,
    unit_price_vnd: 1_000_000,
    total_vnd: 1_000_000,
    request_key: randomUUID(),
    policy_version: 1,
    model_snapshot: '{}',
    created_at: new Date(),
    updated_at: new Date(),
    ...columns,
  });
const holdEntry = (holdId: number, kind: string, amountVnd: number) =>
  insertRow(sequelize, 'reservations.reservation_payment', {
    reservation_id: holdId,
    confirmed_by_user_id: 9,
    kind,
    amount_vnd: amountVnd,
    external_reference: randomUUID(),
    reason: '-',
    created_at: new Date(),
    updated_at: new Date(),
  });

describe('records that agree', () => {
  it('show nothing: orders in every state, a hold and the order it became, a refund', async () => {
    const paid = await order({ prepaid_vnd: 200_000, payment_status: 'PAID', status: 'DELIVERED' });
    await entry(paid, 'receipt', 150_000);
    await entry(paid, 'topup', 50_000);
    await collect(paid, 800_000);

    const cancelled = await order({ prepaid_vnd: 200_000, status: 'CANCELLED' });
    await entry(cancelled, 'receipt', 200_000);
    await entry(cancelled, 'refund', 200_000);
    await giveBack({ type: 'order', id: cancelled });

    const open = await hold({ paid_vnd: 300_000, inventory_allocated: true });
    await holdEntry(open, 'receipt', 400_000);
    await holdEntry(open, 'reversal', 100_000);
    await holdEntry(open, 'unallocated_receipt', 5_000);
    await take({ type: 'reservation', id: open });

    for (const status of ['PROCESSING', 'CANCELLED']) {
      const { id: orderId } = await addOrder(sequelize, [productId], { status });
      const became = await hold({ order_id: orderId, inventory_allocated: status === 'PROCESSING' });
      await take({ type: 'reservation', id: became });
      if (status === 'CANCELLED') await giveBack({ type: 'order', id: orderId });
    }
    expect(await differences()).toEqual([]);
  });

  it('leave out the stock of orders and holds from before the ledger', async () => {
    const created_at = new Date('2026-01-01T00:00:00Z');
    await addOrder(sequelize, [productId], { created_at });
    await hold({ created_at, inventory_allocated: true });
    const { id } = await addOrder(sequelize, [productId]);
    await hold({ created_at, order_id: id, inventory_allocated: true });
    expect(await differences()).toEqual([]);
  });
});

describe('a difference is shown', () => {
  const one = (kind: string, recordId: number, expected: number, actual: number, product: number | null = null) => [
    { kind, recordId, productId: product, expected, actual },
  ];

  it('in the upfront money of an order', async () => {
    const id = await order({ prepaid_vnd: 200_000 });
    await entry(id, 'receipt', 150_000);
    expect(await differences()).toEqual(one('order_deposit', id, 200_000, 150_000));
  });

  it('in the collection: a paid order without all its money, an unpaid one with it', async () => {
    const paid = await order({ payment_status: 'PAID', status: 'DELIVERED' });
    await collect(paid, 900_000);
    const unpaid = await order({ status: 'DELIVERED' });
    await collect(unpaid, 1_000_000);
    expect(await differences()).toEqual([
      ...one('order_collection', paid, 1_000_000, 900_000),
      ...one('order_collection', unpaid, 0, 1_000_000),
    ]);
  });

  it('when more went back than came in', async () => {
    const id = await order({ prepaid_vnd: 200_000 });
    await entry(id, 'receipt', 200_000);
    await entry(id, 'refund', 250_000);
    expect(await differences()).toEqual(one('order_refund', id, 200_000, 250_000));
  });

  it('in the deposit and the goods of a hold', async () => {
    const id = await hold({ paid_vnd: 300_000, inventory_allocated: true });
    await holdEntry(id, 'receipt', 200_000);
    expect(await differences()).toEqual([
      ...one('hold_deposit', id, 300_000, 200_000),
      ...one('hold_stock', id, 1, 0, productId),
    ]);
  });

  it('for money of payOS and a paid refund that no ledger has, under either name of the transfer', async () => {
    const orderId = await order({ prepaid_vnd: 200_000 });
    const linkId = await insertRow(sequelize, 'payments.payment_link', {
      payable_type: 'order',
      payable_id: orderId,
      provider_order_code: 1,
      amount_vnd: 200_000,
    });
    const source = (reference: string) =>
      insertRow(sequelize, 'payments.payment_source', {
        link_id: linkId,
        reference,
        amount_vnd: 200_000,
        verified_by: 'payos_webhook',
      });
    await source('ft-counted');
    await entry(orderId, 'receipt', 200_000, 'PAYOS-FT-COUNTED');
    const lost = await source('FT-LOST');
    const refundId = await insertRow(sequelize, 'refunds.money_operation', {
      purpose: 'purchase_refund',
      entity_id: orderId,
      amount_vnd: 200_000,
      requested_by_user_id: 9,
      request_key: 'r1',
      request_digest: '-',
      status: 'completed',
      details: '{}',
      provider_reference: 'FT-BACK',
      created_at: new Date(),
      updated_at: new Date(),
    });
    expect(await differences()).toEqual([
      ...one('unbooked_transfer', lost, 200_000, 0),
      ...one('unbooked_refund', refundId, 200_000, 0),
    ]);
  });

  it('in the stock of a product that was changed past its ledger, also after the next movement', async () => {
    await sequelize.query('UPDATE products.product SET stock = stock + 3');
    expect(await differences()).toEqual(one('product_stock', productId, 4, 7));
    await take({ type: 'support_case', id: 2 });
    expect(await differences()).toEqual(one('product_stock', productId, 3, 6));
  });

  it('in what an order took: nothing, or still something after it was cancelled', async () => {
    const { id: untaken } = await addOrder(sequelize, [productId]);
    const kept = await order({ status: 'CANCELLED' });
    expect(await differences()).toEqual([
      ...one('order_stock', untaken, 1, 0, productId),
      ...one('order_stock', kept, 0, 1, productId),
    ]);
  });
});

it('the daily job reports each kind once, with its records, and corrects nothing', async () => {
  const ids = [await order({ prepaid_vnd: 200_000 }), await order({ prepaid_vnd: 100_000 })];
  await app.get(ReconciliationFacade).reportDifferences();
  const reported = await vi.waitFor(async () => {
    const rows = await sequelize.query<{ details: object }>('SELECT details FROM audit.incident', {
      type: QueryTypes.SELECT,
    });
    expect(rows).toHaveLength(1);
    return rows[0]!.details;
  });
  expect(reported).toMatchObject({
    where: 'daily reconciliation',
    code: 'order_deposit',
    detail: `2 found (expected / actual). #${ids[0]}: 200000 / 0; #${ids[1]}: 100000 / 0`,
  });
  expect(await differences()).toHaveLength(2);
});

it('is only for an admin', async () => {
  expect((await http().set(signedInAs({ userId: 8, role: 'STAFF' }))).status).toBe(403);
});
