import { CommandBus } from '@nestjs/cqrs';
import type { INestApplication } from '@nestjs/common';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { addProduct } from '#test/fakes/product-rows.js';
import { startApi } from '#test/support/test-apps.js';
import { OrdersFacade } from '#modules/sales/orders/index.js';
import { RecordCollectionCommand } from '#modules/sales/payments/application/commands/record-collection/record-collection.command.js';
import { RecordVerifiedTransferCommand } from '#modules/sales/payments/application/commands/record-verified-transfer/record-verified-transfer.command.js';
import { PaymentsFacade } from '#modules/sales/payments/index.js';
import { RefundsFacade } from '#modules/sales/refunds/index.js';

const CUSTOMER = 1;
const ADMIN = 9;
const DAY_MS = 86_400_000;

let app: INestApplication;
let sequelize: Sequelize;
let facade: OrdersFacade;
let payments: PaymentsFacade;
let commandBus: CommandBus;
let unitOfWork: IUnitOfWork;
let productId: number;
beforeAll(async () => {
  app = await startApi();
  sequelize = app.get(Sequelize);
  facade = app.get(OrdersFacade);
  payments = app.get(PaymentsFacade);
  commandBus = app.get(CommandBus);
  unitOfWork = app.get<IUnitOfWork>(UNIT_OF_WORK);
  await sequelize.query(`INSERT INTO identity."user"
      (id, email, password_hash, first_name, last_name, created_at, updated_at)
    SELECT id, id || '@test.example', '-', 'Test', 'User', now(), now() FROM unnest(ARRAY[1, 2, 9]) id`);
  productId = await addProduct(sequelize);
});
afterAll(() => app.close());
beforeEach(() => sequelize.query('TRUNCATE outbox.messages'));

const insert = async (table: string, row: Readonly<Record<string, unknown>>): Promise<number> => {
  const names = Object.keys(row);
  const [added] = await sequelize.query<{ id: number }>(
    `INSERT INTO ${table} (${names.join(', ')}) VALUES (${names.map((name) => `:${name}`).join(', ')}) RETURNING id`,
    { replacements: row, type: QueryTypes.SELECT },
  );
  return added!.id;
};
const times = { created_at: new Date(), updated_at: new Date() };
/** A paid deposit of 200,000 is due on an order of 1,000,000 VND, unless a test says otherwise. */
const addOrder = async (columns: Readonly<Record<string, unknown>> = {}, products = [productId]) => {
  const id = await insert('orders."order"', {
    user_id: CUSTOMER,
    subtotal_vnd: 1_000_000,
    total_vnd: 1_000_000,
    upfront_due_vnd: 200_000,
    payment_plan: 'deposit',
    requires_collection_confirmation: true,
    recipient_name: 'Nguyễn Văn A',
    phone: '0900000000',
    address: '-',
    city: '-',
    ...times,
    ...columns,
  });
  const lineIds: number[] = [];
  for (const product of products)
    lineIds.push(
      await insert('orders.order_item', {
        order_id: id,
        product_id: product,
        product_name: 'RX-78-2',
        image_url: '/a.webp',
        quantity: 1,
        unit_price_vnd: 1_000_000,
        ...times,
      }),
    );
  return { id, lineIds };
};
let sequence = 0;
const receive = (id: number, amountVnd: number, kind: 'receipt' | 'topup' = 'receipt') =>
  commandBus.execute(
    new RecordVerifiedTransferCommand(id, ADMIN, kind, { amountVnd, externalReference: ref(), reason: 'Bank app' }),
  );
const ref = () => `FT-ORDER-${sequence++}`;
const completed = async () => {
  const rows = await sequelize.query<{ payload: object }>(
    `SELECT payload FROM outbox.messages WHERE topic = 'orders.OrderCompleted.v1'`,
    { type: QueryTypes.SELECT },
  );
  return rows.map(({ payload }) => payload);
};

describe('the money of an order', () => {
  it('is received as a deposit, then in full', async () => {
    const { id } = await addOrder();
    await receive(id, 200_000);
    expect(await facade.find(id)).toMatchObject({ prepaidVnd: 200_000, paymentStatus: 'PENDING' });
    await receive(id, 800_000, 'topup');
    expect(await facade.find(id)).toMatchObject({
      prepaidVnd: 1_000_000,
      paymentStatus: 'PAID',
      paymentSource: 'BANK_TRANSFER',
      requiresCollectionConfirmation: false,
    });
    expect(await completed()).toEqual([]);
  });

  it('completes a delivered order with the cash on delivery, and says so once', async () => {
    const { id } = await addOrder({ status: 'DELIVERED', prepaid_vnd: 200_000, delivered_at: new Date() });
    const collect = () =>
      commandBus.execute(
        new RecordCollectionCommand(id, ADMIN, {
          amountVnd: 800_000,
          externalReference: `COD-${id}-0001`,
          reason: 'Carrier',
        }),
      );
    await collect();
    await collect();
    expect(await facade.find(id)).toMatchObject({ paymentStatus: 'PAID', prepaidVnd: 200_000 });
    expect(await completed()).toEqual([{ orderId: id, customerUserId: CUSTOMER }]);
  });

  it('cannot grow once a waybill fixes the cash on delivery, until that waybill is cancelled', async () => {
    const { id } = await addOrder({ prepaid_vnd: 200_000 });
    const shipmentId = await insert('shipping.order_shipment', {
      order_id: id,
      mode: 'simulate',
      request_key: `waybill-${id}`,
      recipient_snapshot: '{}',
      package_snapshot: '{}',
      shipping_fee_vnd: 0,
      fee_payer: 'shop',
      cod_amount_vnd: 800_000,
      product_balance_vnd: 800_000,
      ...times,
    });
    await expect(receive(id, 100_000, 'topup')).rejects.toMatchObject({ reason: 'WAYBILL_EXISTS' });
    await sequelize.query(`UPDATE shipping.order_shipment SET status = 'CANCELLED' WHERE id = ${shipmentId}`);
    await receive(id, 100_000, 'topup');
  });

  it('is shown to payments with the buyer and the deadline', async () => {
    const createdAt = new Date('2026-12-01T00:00:00Z');
    const { id } = await addOrder({ created_at: createdAt });
    const snapshot = await unitOfWork.run((transaction) => payments.lockPayable({ type: 'order', id }, transaction));
    expect(snapshot).toEqual({
      ownerUserId: CUSTOMER,
      totalVnd: 1_000_000,
      prepaidVnd: 0,
      upfrontDueVnd: 200_000,
      isOpen: true,
      isCancelled: false,
      cancellationFeeVnd: 0,
      hasWaybill: false,
      awaitsCollection: false,
      paymentDueAt: new Date(createdAt.getTime() + DAY_MS),
      buyer: { name: 'Nguyễn Văn A', phone: '0900000000', email: '1@test.example' },
    });
  });

  it('goes back only from cancelled orders that owe it, and the minute job runs without a fake', async () => {
    const cancelled = { status: 'CANCELLED', prepaid_vnd: 200_000, cancelled_at: new Date() };
    const owed = await addOrder(cancelled);
    const undated = await addOrder({ ...cancelled, cancelled_at: null });
    await addOrder({ ...cancelled, user_id: null });
    await addOrder({ ...cancelled, prepaid_vnd: 0 });
    await addOrder({ ...cancelled, cancellation_fee_vnd: 1000 });
    await addOrder({ ...cancelled, cancelled_at: new Date(Date.now() - 2 * DAY_MS) });
    await addOrder({ prepaid_vnd: 200_000 });
    expect(await payments.listRefundable('order', new Date(Date.now() - DAY_MS))).toEqual([owed.id, undated.id]);
    await app.get(RefundsFacade).processRefunds();
  });
});

describe('other modules', () => {
  it('find an order by its id or a line, with its lines', async () => {
    const other = await addProduct(sequelize);
    const { id, lineIds } = await addOrder({ discount_vnd: 50_000 }, [productId, other]);
    const order = await facade.findByLine(lineIds[1]!);
    expect(order).toEqual(await facade.find(id));
    expect(order).toMatchObject({
      id,
      discountVnd: 50_000,
      lines: [
        { id: lineIds[0], productId, quantity: 1, unitPriceVnd: 1_000_000 },
        { id: lineIds[1], productId: other },
      ],
    });
    expect(await facade.find(999_999)).toBeNull();
    expect(await facade.findByLine(999_999)).toBeNull();
  });

  it('see which products were ever sold', async () => {
    const sold = await addProduct(sequelize);
    const unsold = await addProduct(sequelize);
    const first = await addOrder({ status: 'CANCELLED' }, [sold]);
    const second = await addOrder({}, [sold]);
    expect(await facade.listLineIds(sold)).toEqual([second.lineIds[0], first.lineIds[0]]);
    expect(await facade.hasSales([unsold, sold])).toBe(true);
    expect(await facade.hasSales([unsold])).toBe(false);
    expect(await facade.hasSales([])).toBe(false);
  });

  it('list what one customer received lately', async () => {
    const delivered = { user_id: 2, status: 'DELIVERED' };
    const first = await addOrder({ ...delivered, delivered_at: new Date() });
    const undated = await addOrder(delivered);
    await addOrder({ ...delivered, delivered_at: new Date(Date.now() - 2 * DAY_MS) });
    await addOrder({ user_id: 2 });
    const listed = await facade.listDelivered(2, new Date(Date.now() - DAY_MS));
    expect(listed.map(({ id }) => id)).toEqual([undated.id, first.id]);
    expect(listed.every(({ deliveredAt }) => deliveredAt !== null)).toBe(true);
  });

  it('lock orders until their transaction ends, without a deadlock in opposite order', async () => {
    const [a, b] = [await addOrder(), await addOrder()];
    let running = 0;
    const work = (lineIds: number[]) =>
      unitOfWork.run(async (transaction) => {
        const locked = await facade.lockByLines(lineIds, transaction);
        expect([...locked.keys()]).toEqual([a.id, b.id]);
        expect(++running).toBe(1);
        await new Promise((resolve) => setTimeout(resolve, 50));
        running--;
      });
    const lines = [a.lineIds[0]!, b.lineIds[0]!];
    await Promise.all([work(lines), work(lines.toReversed()), work(lines)]);
  });
});
