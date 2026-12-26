import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import request from 'supertest';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { previousShopDay } from '#modules/customers/loyalty/domain/reconciliation/reconciliation.policy.js';
import { LoyaltyFacade } from '#modules/customers/loyalty/index.js';
import { addProduct } from '#test/fakes/product-rows.js';
import { signedInAs } from '#test/support/fake-actor.resolver.js';
import { insertRow } from '#test/support/insert-row.js';
import { startApi } from '#test/support/test-apps.js';

const URL = '/api/v1/admin/loyalty/reconciliations';
const { day, start, end } = previousShopDay(new Date());

let app: Awaited<ReturnType<typeof startApi>>;
let sequelize: Sequelize;
beforeAll(async () => {
  app = await startApi();
  sequelize = app.get(Sequelize);
  await sequelize.query(
    `INSERT INTO identity."user" (id, email, password_hash, first_name, last_name, created_at, updated_at)
     SELECT id, id || '@test.example', '-', 'Test', 'User', now(), now() FROM generate_series(1, 2) id`,
  );
});
afterAll(() => app.close());

const addOrder = (benefits: object | null, columns: Readonly<Record<string, unknown>> = {}) =>
  insertRow(sequelize, 'orders."order"', {
    user_id: 1,
    status: 'PROCESSING',
    payment_status: 'PENDING',
    subtotal_vnd: 1_000_000,
    discount_vnd: 0,
    total_vnd: 1_000_000,
    recipient_name: '-',
    phone: '-',
    address: '-',
    city: '-',
    benefit_snapshot: benefits && JSON.stringify({ kind: 'v6.2', ...benefits }),
    created_at: start,
    updated_at: start,
    ...columns,
  });
const addEntry = (columns: Readonly<Record<string, unknown>>) =>
  insertRow(sequelize, 'loyalty.loyalty_ledger', {
    user_id: 1,
    actor_user_id: 1,
    source_reference: `test:${Math.random()}`,
    kind: 'earn',
    balance_delta: 0,
    lifetime_delta: 0,
    used_delta: 0,
    policy_version: 1,
    reason: '-',
    details: '{}',
    created_at: start,
    ...columns,
  });
const alerts = () =>
  sequelize.query<{ payload: object }>(
    `SELECT payload FROM outbox.messages WHERE topic = 'loyalty.PromotionProblemsFound.v1'`,
    { type: QueryTypes.SELECT },
  );

it('is only for people who manage loyalty', async () => {
  const http = request(app.getHttpServer());
  await http.get(URL).expect(401);
  await http
    .get(URL)
    .set(signedInAs({ userId: 1, role: 'USER' }))
    .expect(403);
});

it('reports the previous day once and tells about each problem', async () => {
  const both = { status: 'STACK_VALID', voucher: { discountVnd: 80_000 }, rank: { discountVnd: 20_000 } };
  const alone = { status: 'VOUCHER_ONLY_VALID', voucher: { discountVnd: 50_000 }, rank: null };
  // The status says which of the two profits is the real one.
  const loses = await addOrder({ ...both, internal: { stackProfitVnd: -1, plainProfitVnd: 90_000 } });
  await addOrder({ ...alone, internal: { stackProfitVnd: -1, plainProfitVnd: 0 } }, { shipping_discount_vnd: 30_000 });
  await addOrder({ ...alone, internal: { plainProfitVnd: -5 } }, { status: 'CANCELLED' });
  await addOrder(null);
  // Of the days around it.
  await addOrder({ ...both, internal: { stackProfitVnd: -1 } }, { created_at: end });
  await addOrder({ ...both, internal: { stackProfitVnd: -1 } }, { created_at: new Date(start.getTime() - 1) });

  const details = JSON.stringify({ orderId: loses });
  await addEntry({ balance_delta: 10, lifetime_delta: 10, details });
  await addEntry({ balance_delta: 10, lifetime_delta: 10, details });
  await addEntry({ kind: 'reverse', balance_delta: -4, lifetime_delta: -4 });
  await addEntry({ kind: 'redeem', balance_delta: -6, used_delta: 6 });
  await addEntry({ user_id: 2, kind: 'reverse', balance_delta: -3, created_at: end });

  const changed = await addProduct(sequelize, { price_vnd: 900_000 });
  const same = await addProduct(sequelize);
  for (const [product_id, status] of [
    [changed, 'APPROVED'],
    [same, 'APPROVED'],
  ])
    await insertRow(sequelize, 'pricing.product_price_approval', {
      product_id,
      version: 1,
      list_price_vnd: 1_000_000,
      proof: '-',
      status,
      reason: '-',
      proposed_by_user_id: 1,
      created_at: start,
      updated_at: start,
    });

  const loyalty = app.get(LoyaltyFacade);
  await Promise.all([loyalty.reconcilePromotions(), loyalty.reconcilePromotions()]);
  await loyalty.reconcilePromotions();

  const { body } = await request(app.getHttpServer())
    .get(URL)
    .set(signedInAs({ userId: 1, role: 'ADMIN' }))
    .expect(200);
  const problems = {
    negativeProfitOrderIds: [loses],
    doubleEarnedOrderIds: [loses],
    changedPriceProductIds: [changed],
  };
  expect(body).toMatchObject([
    {
      day,
      problemCount: 3,
      report: {
        from: start.toISOString(),
        to: end.toISOString(),
        policyVersion: null,
        orders: {
          orders: 4,
          cancelled: 1,
          withBenefits: 3,
          stackValid: 1,
          voucherOnly: 2,
          voucherDiscountVnd: 180_000,
          rankDiscountVnd: 20_000,
          shippingDiscountVnd: 30_000,
        },
        points: {
          earned: 20,
          reversed: -4,
          redeemed: 6,
          reserveVnd: 20 * 1120,
          availablePoints: 10,
          membersInDebt: 1,
        },
        problems,
      },
    },
  ]);
  expect(await alerts()).toMatchObject([{ payload: { day, ...problems } }]);
});
