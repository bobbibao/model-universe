import { CommandBus } from '@nestjs/cqrs';
import { QueryTypes } from 'sequelize';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createPaymentsTestbed } from '#test/fakes/payments-testbed.js';
import { signedInAs } from '#test/support/fake-actor.resolver.js';
import { ConfirmRefundCommand } from '#modules/sales/payments/application/commands/confirm-refund/confirm-refund.command.js';
import type { IRefundView } from '#modules/sales/payments/application/views/refund.view.js';

const customer = signedInAs({ userId: 1, role: 'USER' });
const stranger = signedInAs({ userId: 2, role: 'USER' });
const staff = signedInAs({ userId: 8, role: 'STAFF', scopes: ['finance'] });
const admin = signedInAs({ userId: 9, role: 'ADMIN' });
const adminWithFinance = signedInAs({ userId: 9, role: 'ADMIN', scopes: ['finance'] });
const reviewer = signedInAs({ userId: 10, role: 'ADMIN', scopes: ['finance'] });

let bed: Awaited<ReturnType<typeof createPaymentsTestbed>>;
beforeAll(async () => {
  bed = await createPaymentsTestbed();
  await bed.sequelize.query(`INSERT INTO identity."user"
      (id, email, password_hash, first_name, last_name, created_at, updated_at)
    VALUES (10, '10@test.example', '-', 'Test', 'Reviewer', now(), now())`);
});
afterAll(() => bed.app.close());
beforeEach(() => bed.sequelize.query('TRUNCATE outbox.messages'));

let sequence = 0;
const newKey = () => `refund-key-${sequence++}`;
const send = (path: string, actor: Record<string, string>, body: object, key = newKey()) =>
  request(bed.app.getHttpServer())
    .post(`/api/v1/${path}`)
    .set({ ...actor, 'Idempotency-Key': key })
    .send(body);
const list = (actor: Record<string, string>, query = '') =>
  request(bed.app.getHttpServer()).get(`/api/v1/admin/refunds${query}`).set(actor);

const wanted = {
  amountVnd: 200_000,
  reason: 'Hoàn cọc đơn đã huỷ',
  account: { bank: '970422', number: '0123456789', holder: 'NGUYEN VAN KHACH' },
};
const addCancelledOrder = (ownerUserId: number | null = 1) =>
  bed.orders.add({ ownerUserId, prepaidVnd: 200_000, isOpen: false, isCancelled: true });
const countOf = async (orderId: number) => {
  const [row] = await bed.sequelize.query<{ count: number }>(
    'SELECT count(*)::integer AS count FROM payments.money_operation WHERE entity_id = :orderId',
    { replacements: { orderId }, type: QueryTypes.SELECT },
  );
  return row!.count;
};
const requestRefund = async (orderId: number): Promise<IRefundView> => {
  const answer = await send(`admin/orders/${orderId}/refunds`, admin, wanted);
  expect(answer.status).toBe(200);
  return answer.body as IRefundView;
};
const decide = (refundId: number, actor: Record<string, string>, changed: object = {}) =>
  send(`admin/refunds/${refundId}/decision`, actor, {
    isApproved: true,
    reason: 'Checked',
    expectedVersion: 0,
    ...changed,
  });

describe('a refund request', () => {
  it('of the customer waits for a reviewer and shows them only their own status', async () => {
    const orderId = await addCancelledOrder();
    const answer = await send(`orders/${orderId}/refunds`, customer, wanted);
    expect(answer.status).toBe(200);
    const { id: refundId } = answer.body as { id: number };
    expect(answer.body).toEqual({
      id: refundId,
      status: 'requested',
      amountVnd: 200_000,
      createdAt: expect.any(String) as string,
    });
    expect(await bed.publishedEvents()).toEqual([
      {
        type: 'payments.RefundRequested.v1',
        refundId,
        purpose: 'purchase_refund',
        entityId: orderId,
        amountVnd: 200_000,
        isByCustomer: true,
      },
    ]);
  });

  it('is stored once for one key, also when the kept answer is gone or both arrive together', async () => {
    const orderId = await addCancelledOrder();
    const key = newKey();
    const path = `orders/${orderId}/refunds`;
    const answers = await Promise.all([send(path, customer, wanted, key), send(path, customer, wanted, key)]);
    expect(answers.map(({ status }) => status)).toContain(200);
    await bed.sequelize.query('TRUNCATE platform.idempotency_key');
    const again = await send(path, customer, wanted, key);
    expect(again.status).toBe(200);
    expect(await countOf(orderId)).toBe(1);
    expect(await bed.publishedEvents()).toHaveLength(1);

    await bed.sequelize.query('TRUNCATE platform.idempotency_key');
    const other = await send(path, customer, { ...wanted, reason: 'Other' }, key);
    expect(other.status).toBe(409);
    expect(other.body).toMatchObject({ reason: 'REFUND_KEY_REUSED' });
  });

  it('claims the money: a second one finds nothing left, until the first is rejected', async () => {
    const orderId = await addCancelledOrder();
    const path = `admin/orders/${orderId}/refunds`;
    const answers = await Promise.all([send(path, admin, wanted), send(path, admin, wanted)]);
    expect(answers.map(({ status }) => status).toSorted()).toEqual([200, 409]);
    const { id } = answers.find(({ status }) => status === 200)!.body as IRefundView;
    await decide(id, reviewer, { isApproved: false }).expect(200);
    await send(path, admin, wanted).expect(200);
  });

  it('for a guest comes from staff', async () => {
    const orderId = await addCancelledOrder(null);
    expect(await requestRefund(orderId)).toMatchObject({ requestedByUserId: 9, account: wanted.account });
    expect(await bed.publishedEvents()).toMatchObject([{ isByCustomer: false }]);
  });

  it('is refused while the order is not cancelled, and for a part of the money', async () => {
    const open = await bed.orders.add({ prepaidVnd: 200_000 });
    expect((await send(`orders/${open}/refunds`, customer, wanted)).status).toBe(409);
    const part = await send(`orders/${await addCancelledOrder()}/refunds`, customer, { ...wanted, amountVnd: 100_000 });
    expect(part.status).toBe(409);
    expect(part.body).toMatchObject({ reason: 'REFUND_AMOUNT' });
    expect(await bed.publishedEvents()).toEqual([]);
  });

  it.each<object>([
    { account: { ...wanted.account, bank: 'MBBank' } },
    { account: { ...wanted.account, number: '01-AB' } },
    { account: { ...wanted.account, holder: 'N'.repeat(151) } },
    { amountVnd: 0 },
    { reason: ' ' },
  ])('is refused with %o', async (wrong) => {
    const orderId = await addCancelledOrder();
    expect((await send(`orders/${orderId}/refunds`, customer, { ...wanted, ...wrong })).status).toBe(400);
  });

  it('may not use a key the server makes itself', async () => {
    const orderId = await addCancelledOrder();
    const key = `refund-to-source:purchase_refund:${orderId}:1`;
    expect((await send(`orders/${orderId}/refunds`, customer, wanted, key)).status).toBe(400);
  });
});

describe('a decision', () => {
  it('of a second person lets the bank pay, and nothing is left to refund afterwards', async () => {
    const orderId = await addCancelledOrder();
    const { id } = await requestRefund(orderId);
    const approved = await decide(id, reviewer);
    expect(approved.status).toBe(200);
    expect(approved.body).toMatchObject({ status: 'approved', version: 1, approvedByUserId: 10 });
    expect((await bed.publishedEvents()).at(-1)).toMatchObject({
      type: 'payments.RefundDecided.v1',
      refundId: id,
      isApproved: true,
    });

    const { accountHash } = approved.body as IRefundView;
    const payout = {
      isSucceeded: true,
      amountVnd: 200_000,
      accountHash,
      externalReference: `BANK-OUT-${id}`,
      eventId: `event-${id}`,
    };
    expect(await bed.app.get(CommandBus).execute(new ConfirmRefundCommand(id, payout, 'bank_signature'))).toBe(true);
    const again = await send(`admin/orders/${orderId}/refunds`, admin, wanted);
    expect(again.status).toBe(409);
  });

  it('is refused for the person who asked', async () => {
    const { id } = await requestRefund(await addCancelledOrder());
    const refused = await decide(id, adminWithFinance);
    expect(refused.status).toBe(403);
    expect(refused.body).toMatchObject({ reason: 'SECOND_APPROVER_REQUIRED' });
  });

  it('counts once when two reviewers decide together', async () => {
    const { id } = await requestRefund(await addCancelledOrder());
    const answers = await Promise.all([decide(id, reviewer), decide(id, reviewer, { isApproved: false })]);
    expect(answers.map(({ status }) => status).toSorted()).toEqual([200, 409]);
  });

  it('is refused for an old version and an unknown refund', async () => {
    const { id } = await requestRefund(await addCancelledOrder());
    expect((await decide(id, reviewer, { expectedVersion: 5 })).status).toBe(409);
    expect((await decide(2_000_000_000, reviewer)).status).toBe(404);
  });
});

it('lists the newest refunds first and goes on with older ones', async () => {
  const older = await requestRefund(await addCancelledOrder());
  const newer = await requestRefund(await addCancelledOrder());
  const first = await list(reviewer);
  expect(first.status).toBe(200);
  const { refunds, nextBefore } = first.body as { refunds: IRefundView[]; nextBefore: number | null };
  expect(refunds.slice(0, 2).map(({ id }) => id)).toEqual([newer.id, older.id]);
  expect(nextBefore).toBeNull();
  const second = await list(reviewer, `?before=${newer.id}`);
  expect((second.body as { refunds: IRefundView[] }).refunds[0]?.id).toBe(older.id);
  expect((await list(reviewer, '?before=x')).status).toBe(400);
});

describe('access', () => {
  it('a customer asks for their own order only', async () => {
    const path = `orders/${await addCancelledOrder()}/refunds`;
    expect((await send(path, {}, wanted)).status).toBe(401);
    expect((await send(path, stranger, wanted)).status).toBe(404);
  });

  it('staff and customers never handle refunds', async () => {
    const orderId = await addCancelledOrder();
    for (const [actor, status] of [
      [{}, 401],
      [customer, 403],
      [staff, 403],
    ] as const) {
      expect((await send(`admin/orders/${orderId}/refunds`, actor, wanted)).status).toBe(status);
      expect((await decide(1, actor)).status).toBe(status);
      expect((await list(actor)).status).toBe(status);
    }
  });

  it('an admin sees and decides refunds only with the finance scope', async () => {
    for (const refused of [await decide(1, admin), await list(admin)]) {
      expect(refused.status).toBe(403);
      expect(refused.body).toMatchObject({ reason: 'FINANCE_SCOPE_REQUIRED' });
    }
  });
});
