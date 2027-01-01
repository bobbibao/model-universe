import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { addOrder } from '#test/fakes/order-rows.js';
import { insertRow } from '#test/support/insert-row.js';
import { type AccountTestbed, createAccountTestbed } from '../account-testbed.js';
import { OWN_ROWS } from '../own-rows.js';

let bed: AccountTestbed;
let userId: number;
let token: string;
beforeAll(async () => {
  bed = await createAccountTestbed();
  userId = await bed.addUser('USER');
  token = await bed.connectCustomer(userId);
});
afterAll(() => bed.app.close());

const add = async (name: string, ownerId = userId) => OWN_ROWS[name]!.add(bed.sequelize, ownerId, await bed.addKit());
const givePoints = (points: number) =>
  insertRow(bed.sequelize, 'loyalty.loyalty_ledger', {
    ...{ user_id: userId, actor_user_id: bed.ownerId, source_reference: randomUUID(), kind: 'adjust' },
    ...{ balance_delta: points, policy_version: 1, reason: '-', created_at: new Date() },
  });
const auditOf = (operation: string) =>
  bed.readRows(
    `SELECT actor_user_id AS "userId", application FROM audit.audit_event
      WHERE action = 'accountMcp.run' AND entity_id = :operation`,
    { operation },
  );

describe('the tools for what customers do most', () => {
  it('list the orders of the person, and follow one', async () => {
    const orderId = await add('orderId');
    await addOrder(bed.sequelize, [await bed.addKit()], { user_id: await bed.addUser('USER') });
    const { body } = await bed.call(token, 'my_orders');
    expect(body).toMatchObject({ answer: { orders: { items: [{ id: orderId }], total: 1 } } });
    expect((await bed.call(token, 'follow_order', { orderId })).body).toMatchObject({
      answer: { order: { id: orderId }, parcels: [] },
    });
    expect((await bed.call(token, 'follow_order', { orderId: 987_654 })).isError).toBe(true);
  });

  it('say what can go back, and lead to the page where the video is sent', async () => {
    const { id: orderId } = await addOrder(bed.sequelize, [await bed.addKit()], {
      ...{ user_id: userId, status: 'DELIVERED' },
    });
    const { body } = await bed.call(token, 'return_order', { orderId });
    expect(body).toMatchObject({
      answer: { page: 'https://shop.example/vi/order-history', options: { lines: [{ returnable: 1 }] } },
    });
    expect((await bed.call(token, 'prepare_change', { operation: 'Return.request', input: {} })).text).toContain(
      'There is no operation',
    );
  });

  it('spend points only after a yes', async () => {
    await insertRow(bed.sequelize, 'policies.commerce_policy', {
      ...{ name: 'loyalty', version: 1, settings: '{"returnControlDays":7,"voucherExpiryDays":30}', reason: '-' },
      ...{ approved_by_user_id: bed.ownerId, created_at: new Date() },
    });
    await givePoints(5000);
    const { body: before } = await bed.call(token, 'my_points');
    const { rewards } = (before.answer as { membership: { rewards: { key: string; pointsCost: number }[] } })
      .membership;
    const [reward] = rewards;
    const prepared = await bed.call(token, 'spend_points', { rewardKey: reward!.key });
    expect(prepared.body).toMatchObject({ sentence: 'Đổi điểm lấy phiếu giảm giá hoặc quà' });
    const spent = () => bed.readRows('SELECT 1 FROM loyalty.loyalty_redemption WHERE user_id = :userId', { userId });
    expect(await spent()).toHaveLength(0);
    const { changeId } = prepared.body;

    const somebody = await bed.connectCustomer(await bed.addUser('USER'));
    expect((await bed.call(somebody, 'confirm_change', { changeId })).text).toContain('This confirmation is over');
    expect(await bed.call(token, 'confirm_change', { changeId })).toMatchObject({ isError: false });
    expect(await spent()).toHaveLength(1);
    expect(await auditOf('Membership.redeem')).toEqual([{ userId, application: 'Claude Code' }]);
  });
});

describe('the bridge', () => {
  it('finds what a customer can do, and nothing of the admin site', async () => {
    const { text } = await bed.call(token, 'find_operation', { words: 'cancel an order' });
    expect(text).toContain('Order.cancel');
    expect(text).not.toContain('Admin');
    expect((await bed.read(token, 'AdminOrder.list')).text).toContain('There is no operation');
    // Signing in, passwords and connections stay on the site.
    for (const words of ['change my password', 'second factor', 'connections'])
      expect((await bed.call(token, 'find_operation', { words })).text).not.toMatch(
        /Password|Session|SecondFactor|Connection\./,
      );
  });

  it('does small things at once', async () => {
    const productId = await bed.addKit();
    expect(await bed.change(token, 'Wishlist.add', { productId })).toMatchObject({ isError: false });
    expect((await bed.read(token, 'Wishlist.list')).text).toContain(String(productId));
  });

  it('needs the right for the area', async () => {
    const reader = await bed.connectCustomer(userId, ['my-orders:read']);
    const cancelled = { orderId: await add('orderId'), reason: 'changed_mind' };
    expect((await bed.agree(reader, 'Order.cancel', cancelled)).text).toContain('it lacks my-orders:write');
    expect((await bed.read(reader, 'Addresses.list')).text).toContain('it lacks my-account:read');
    // Guests see these too, but whoever is signed in sees their own points or prices there.
    expect((await bed.read(reader, 'Promotions.promotions')).text).toContain('it lacks my-points:read');
    expect((await bed.read(reader, 'Recommendations.list')).text).toContain('it lacks my-account:read');
    expect(await bed.read(reader, 'Sales.list')).toMatchObject({ isError: false });
    // An application that hears this asks the person for the missing right.
    const refused = await bed.callTool(reader, 'my_points', { audience: 'shop' }).expect(403);
    expect(refused.get('WWW-Authenticate')).toMatch(/insufficient_scope.*my-points:read/);
    expect(await bed.agree(token, 'Order.cancel', cancelled)).toMatchObject({ isError: false });
  });

  it('takes no photo of somebody else as proof', async () => {
    const [reservationId, foreign, own] = [
      await add('reservationId'),
      await add('fileId', await bed.addUser('USER')),
      await add('fileId'),
    ];
    const attach = (fileId: number) =>
      bed.agree(token, 'Reservation.attachEvidence', { reservationId, evidenceIds: [fileId] });
    expect(await attach(foreign)).toMatchObject({ isError: true });
    expect(await attach(own)).toMatchObject({ isError: false });
  });
});
