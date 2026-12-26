import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { INewDomainEvent } from '#common/application/events/domain-event.interface.js';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { profileCompletedEvent } from '#events/identity.events.js';
import { orderCompletedEvent } from '#events/orders.events.js';
import { refundCompletedEvent } from '#events/refunds.events.js';
import { saleRefundedEvent } from '#events/returns.events.js';
import { CreditPointsOnOrderCompletedHandler } from '#modules/customers/loyalty/application/points/event-handlers/credit-points-on-order-completed.handler.js';
import { RecountPointsOnRefundCompletedHandler } from '#modules/customers/loyalty/application/points/event-handlers/recount-points-on-refund-completed.handler.js';
import { RecountPointsOnSaleRefundedHandler } from '#modules/customers/loyalty/application/points/event-handlers/recount-points-on-sale-refunded.handler.js';
import { RewardProfileOnProfileCompletedHandler } from '#modules/customers/loyalty/application/missions/event-handlers/reward-profile-on-profile-completed.handler.js';
import { LoyaltyFacade } from '#modules/customers/loyalty/index.js';
import { insertRow } from '#test/support/insert-row.js';
import { startApi } from '#test/support/test-apps.js';

const DAY_MS = 86_400_000;
const daysAgo = (days: number) => new Date(Date.now() - days * DAY_MS);

let app: INestApplication;
let sequelize: Sequelize;
let userId = 100;
beforeAll(async () => {
  app = await startApi();
  sequelize = app.get(Sequelize);
});
afterAll(() => app.close());
beforeEach(async () => {
  userId++;
  await sequelize.query(
    `INSERT INTO identity."user" (id, email, password_hash, first_name, last_name, created_at, updated_at)
     VALUES (:userId, :userId || '@test.example', '-', 'Test', 'User', now(), now())`,
    { replacements: { userId } },
  );
});

const addOrder = (columns: Readonly<Record<string, unknown>> = {}) =>
  insertRow(sequelize, 'orders."order"', {
    user_id: userId,
    status: 'DELIVERED',
    payment_status: 'PAID',
    subtotal_vnd: 1_000_000,
    discount_vnd: 100_000,
    total_vnd: 900_000,
    recipient_name: '-',
    phone: '-',
    address: '-',
    city: '-',
    delivered_at: daysAgo(8),
    created_at: daysAgo(9),
    updated_at: new Date(),
    ...columns,
  });
const addReturn = (orderId: number, columns: Readonly<Record<string, unknown>>) =>
  insertRow(sequelize, 'returns.return_request', {
    order_id: orderId,
    user_id: userId,
    created_at: new Date(),
    updated_at: new Date(),
    ...columns,
  });
const refund = (orderId: number, merchandiseVnd: number) =>
  insertRow(sequelize, 'payments.order_refund', {
    order_id: orderId,
    actor_user_id: userId,
    external_reference: randomUUID(),
    merchandise_vnd: merchandiseVnd,
    reason: '-',
    created_at: new Date(),
  });
const ledger = () =>
  sequelize.query<{ source_reference: string; balance_delta: number }>(
    `SELECT source_reference, balance_delta FROM loyalty.loyalty_ledger WHERE user_id = :userId ORDER BY id`,
    { replacements: { userId }, type: QueryTypes.SELECT },
  );
const delivered = <T>(event: INewDomainEvent<T>) => ({ ...event, id: randomUUID(), occurredAt: new Date() });
const complete = (orderId: number) =>
  app
    .get(CreditPointsOnOrderCompletedHandler)
    .handle(delivered(orderCompletedEvent.of({ orderId, customerUserId: userId })));
const refundPaid = (entityId: number, purpose: 'purchase_refund' | 'hold_refund' = 'purchase_refund') =>
  app.get(RecountPointsOnRefundCompletedHandler).handle(
    delivered(
      refundCompletedEvent.of({
        refundId: 1,
        purpose,
        entityId,
        amountVnd: 1,
        externalReference: '-',
        verifiedBy: 'owner',
      }),
    ),
  );
const saleRefunded = (orderId: number) =>
  app.get(RecountPointsOnSaleRefundedHandler).handle(delivered(saleRefundedEvent.of({ orderId, amountVnd: 1 })));
const creditMatured = () => app.get(LoyaltyFacade).creditMaturedOrders();

describe('without an approved policy', () => {
  it('gives the points when the order is completed, and never by the job', async () => {
    const orderId = await addOrder();
    await creditMatured();
    expect(await ledger()).toEqual([]);
    await Promise.all([complete(orderId), complete(orderId)]);
    await complete(orderId);
    expect(await ledger()).toEqual([{ source_reference: `order:${orderId}`, balance_delta: 22 }]);
    const events = await sequelize.query(
      `SELECT payload FROM outbox.messages WHERE topic = 'loyalty.PointsEarned.v1'
         AND payload::text LIKE '%"userId": ' || :userId || ',%'`,
      { replacements: { userId }, type: QueryTypes.SELECT },
    );
    expect(events).toHaveLength(1);
  });

  it('a refund never gives the first points of an order', async () => {
    const orderId = await addOrder();
    await refund(orderId, 100_000);
    await refundPaid(orderId);
    await saleRefunded(orderId);
    expect(await ledger()).toEqual([]);
  });

  it('takes points back once after a refund, also when two refunds end together', async () => {
    const orderId = await addOrder();
    await complete(orderId);
    await refund(orderId, 100_000);
    await refund(orderId, 400_000);
    await refundPaid(orderId, 'hold_refund');
    expect(await ledger()).toHaveLength(1);
    await Promise.all([refundPaid(orderId), saleRefunded(orderId)]);
    expect(await ledger()).toEqual([
      { source_reference: `order:${orderId}`, balance_delta: 22 },
      { source_reference: `order:${orderId}:net:400000`, balance_delta: -12 },
    ]);
  });
});

describe('the points of a review and a profile', () => {
  it('come once', async () => {
    const reward = () =>
      app
        .get<IUnitOfWork>(UNIT_OF_WORK)
        .run((transaction) =>
          app.get(LoyaltyFacade).rewardReview(userId, { reviewId: userId, productId: 1, hasMedia: true }, transaction),
        );
    expect(await reward()).toEqual({ points: 40, balance: 40 });
    expect(await reward()).toEqual({ points: 40, balance: 40 });
    const completeProfile = () =>
      app.get(RewardProfileOnProfileCompletedHandler).handle(delivered(profileCompletedEvent.of({ userId })));
    await Promise.all([completeProfile(), completeProfile()]);
    expect(await ledger()).toEqual([
      { source_reference: `review:${userId}`, balance_delta: 40 },
      { source_reference: `profile_completion:${userId}`, balance_delta: 50 },
    ]);
  });
});

/** Last: the policy stays for the tests after it. */
describe('with an approved policy', () => {
  beforeAll(async () => {
    const [approver] = await sequelize.query<{ id: number }>('SELECT max(id) AS id FROM identity."user"', {
      type: QueryTypes.SELECT,
    });
    for (const [version, days, age] of [
      [1, 0, 60],
      [2, 7, 1],
    ])
      await insertRow(sequelize, 'policies.commerce_policy', {
        name: 'loyalty',
        version,
        settings: JSON.stringify({ returnControlDays: days }),
        approved_by_user_id: approver!.id,
        reason: '-',
        created_at: daysAgo(age!),
      });
  });

  it('gives the points only after the days of return control', async () => {
    const orderId = await addOrder({ delivered_at: daysAgo(6) });
    await complete(orderId);
    await creditMatured();
    expect(await ledger()).toEqual([]);
    await sequelize.query(`UPDATE orders."order" SET delivered_at = :at WHERE id = :orderId`, {
      replacements: { at: daysAgo(7.1), orderId },
    });
    await Promise.all([creditMatured(), creditMatured()]);
    expect(await ledger()).toEqual([{ source_reference: `order:${orderId}`, balance_delta: 22 }]);
  });

  it('leaves out what is unpaid, disputed or older than the first approval', async () => {
    await addOrder({ payment_status: 'PENDING' });
    await addOrder({ status: 'SHIPPED' });
    await addOrder({ delivered_at: daysAgo(61) });
    await addReturn(await addOrder(), { status: 'REQUESTED' });
    await addReturn(await addOrder(), { status: 'RECEIVED', resolution_status: 'offered' });
    await creditMatured();
    expect(await ledger()).toEqual([]);
    await addReturn(await addOrder(), { status: 'REJECTED' });
    await addReturn(await addOrder(), { status: 'RECEIVED', resolution_status: 'resolved' });
    await creditMatured();
    expect(await ledger()).toHaveLength(2);
  });
});
