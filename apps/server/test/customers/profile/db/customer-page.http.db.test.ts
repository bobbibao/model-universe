import { customerPageResponseSchema } from '#modules/customers/profile/dto/customer-page.dto.js';
import { Sequelize } from 'sequelize-typescript';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { addOrder } from '#test/fakes/order-rows.js';
import { addProduct } from '#test/fakes/product-rows.js';
import { signedInAs } from '#test/support/fake-actor.resolver.js';
import { startApi } from '#test/support/test-apps.js';

const admin = signedInAs({ userId: 9, role: 'ADMIN' });

let app: Awaited<ReturnType<typeof startApi>>;
let sequelize: Sequelize;
beforeAll(async () => {
  app = await startApi();
  sequelize = app.get(Sequelize);
  await sequelize.query(
    `INSERT INTO identity."user"
       (id, email, password_hash, google_subject, first_name, last_name, phone, created_at, updated_at)
     SELECT id, id || '@test.example', '-', CASE id WHEN 1 THEN 'google-1' END, 'Lan', 'Trần', '0988888888', now(), now()
       FROM unnest(ARRAY[1, 2, 9]) id`,
  );
});
afterAll(() => app.close());

const page = (userId: number, actor: Readonly<Record<string, string>> = admin) =>
  request(app.getHttpServer()).get(`/api/v1/admin/users/${userId}/profile`).set(actor);

it('is for admins only', async () => {
  await page(1, {}).expect(401);
  await page(1, signedInAs({ userId: 1, role: 'USER' })).expect(403);
  await page(1, signedInAs({ userId: 8, role: 'STAFF' })).expect(403);
  await page(404).expect(404);
});

describe('the page of a customer', () => {
  it('holds what each module knows about them, and nothing of somebody else', async () => {
    const [zaku, nu] = [await addProduct(sequelize), await addProduct(sequelize)];
    const courier = { fulfillment_method: 'COURIER_COD', phone: '0901234567', address: '12 Lê Lợi', city: 'TP.HCM' };
    const delivered = { ...courier, status: 'DELIVERED', delivered_at: new Date('2026-03-02T00:00:00Z') };
    const first = await addOrder(sequelize, [zaku, nu], { ...delivered, total_vnd: 900_000, discount_vnd: 100_000 });
    await addOrder(sequelize, [zaku], delivered);
    await addOrder(sequelize, [nu], { status: 'CANCELLED' });
    const open = await addOrder(sequelize, [zaku]);
    await addOrder(sequelize, [nu], { user_id: 2 });
    await sequelize.query(
      `INSERT INTO engagement.contact_message (name, email, phone, message, status, created_at, updated_at)
       VALUES ('Lan', '1@test.example', '0901234567', repeat('a', 400), 'NEW', now(), now()),
              ('An', '2@test.example', NULL, 'Của người khác', 'NEW', now(), now());
       INSERT INTO engagement.wishlist_item (user_id, product_id, created_at, updated_at)
       VALUES (1, :zaku, now(), now()), (2, :zaku, now(), now());
       INSERT INTO loyalty.loyalty_ledger
         (user_id, actor_user_id, source_reference, kind, balance_delta, lifetime_delta, policy_version, reason, created_at)
       VALUES (1, 9, 'test:1', 'adjust', 5, 0, 1, 'Tặng', now());
       INSERT INTO returns.return_request (order_id, user_id, status, created_at, updated_at)
       VALUES (:orderId, 1, 'REQUESTED', now(), now())`,
      { replacements: { zaku, orderId: first.id } },
    );

    const { body } = await page(1).expect(200);
    expect(body).toMatchObject({
      account: { id: 1, lastName: 'Trần', isGoogleLinked: true },
      stats: {
        orders: 4,
        delivered: 2,
        open: 1,
        cancelled: 1,
        spentVnd: 1_900_000,
        averageOrderVnd: 950_000,
        discountVnd: 100_000,
        lastDeliveredAt: '2026-03-02T00:00:00.000Z',
        returns: 1,
        wishlist: 1,
      },
      topProducts: [
        { productId: zaku, quantity: 3 },
        { productId: nu, quantity: 1 },
      ],
      addresses: [{ value: '12 Lê Lợi, TP.HCM', uses: 2, sources: ['order'] }],
      loyalty: { available: 5, tier: { points: 0 }, history: [{ kind: 'adjust', balanceDelta: 5 }] },
      vouchers: [],
      holds: [],
      returns: [{ orderId: first.id, code: null, stage: 'waiting' }],
      messages: [{ message: 'a'.repeat(300) }],
    });
    expect(customerPageResponseSchema.parse(body)).toEqual(body);
    const { orders, phones } = body as { orders: { id: number }[]; phones: { value: string; uses: number }[] };
    expect(orders[0]?.id).toBe(open.id);
    expect(phones.find(({ value }) => value === '0901234567')).toMatchObject({
      uses: 3,
      sources: ['order', 'contact'],
    });
    expect(JSON.stringify(body)).not.toMatch(/commerceScopes|passwordHash|password_hash|google-1/);
    expect((await page(2).expect(200)).body).toMatchObject({
      account: { isGoogleLinked: false },
      stats: { orders: 1 },
    });
  });
});
