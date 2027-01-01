import { CommandBus } from '@nestjs/cqrs';
import { QueryTypes } from 'sequelize';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { providerTransaction } from '#test/fakes/fake-payment-gateway.js';
import { createPaymentsTestbed } from '#test/fakes/payments-testbed.js';
import { signedInAs } from '#test/support/fake-actor.resolver.js';
import { CreatePaymentLinkCommand } from '#modules/sales/payments/application/commands/create-payment-link/create-payment-link.command.js';
import { RecordProviderPaymentCommand } from '#modules/sales/payments/application/commands/record-provider-payment/record-provider-payment.command.js';
import type { IRefundView } from '#modules/sales/refunds/application/queries/refund.view.js';
import { RefundsFacade } from '#modules/sales/refunds/index.js';

const CUSTOMER = 1;
const OWNER = 9;
const REVIEWER = 10;
const AMOUNT = 400_000;
const owner = signedInAs({ userId: OWNER, role: 'ADMIN', scopes: ['finance', 'compliance'] });
const finance = signedInAs({ userId: REVIEWER, role: 'ADMIN', scopes: ['finance', 'compliance'] });
const customer = signedInAs({ userId: CUSTOMER, role: 'USER' });

let bed: Awaited<ReturnType<typeof createPaymentsTestbed>>;
let commandBus: CommandBus;
let facade: RefundsFacade;
beforeAll(async () => {
  // The payout account is configured, and automatic refunds are on: only the way they are paid is left at its default.
  for (const key of ['CLIENT_ID', 'API_KEY', 'CHECKSUM_KEY']) vi.stubEnv(`PAYOS_PAYOUT_${key}`, 'fake');
  vi.stubEnv('REFUND_TO_SOURCE_AUTO', 'on');
  bed = await createPaymentsTestbed();
  commandBus = bed.app.get(CommandBus);
  facade = bed.app.get(RefundsFacade);
  await bed.sequelize.query(`INSERT INTO identity."user"
      (id, email, password_hash, first_name, last_name, created_at, updated_at)
    VALUES (${REVIEWER}, '10@test.example', '-', 'Test', 'Reviewer', now(), now())`);
});
afterAll(() => bed.app.close());
beforeEach(() => bed.sequelize.query('UPDATE public.fake_payable SET is_cancelled = false'));

let sequence = Date.now();
const newReference = () => `FT${sequence++}`;
const select = (sql: string, id: number) =>
  bed.sequelize.query<Record<string, unknown>>(sql, { replacements: { id }, type: QueryTypes.SELECT });
const send = (path: string, actor: Record<string, string>, body: object = {}, key = `manual-key-${sequence++}`) =>
  request(bed.app.getHttpServer())
    .post(`/api/v1/${path}`)
    .set({ ...actor, 'Idempotency-Key': key })
    .send(body);
const addCancelledOrder = async (): Promise<number> => {
  const id = await bed.orders.add({ totalVnd: 10_000_000, upfrontDueVnd: AMOUNT });
  await commandBus.execute(new CreatePaymentLinkCommand({ type: 'order', id }, CUSTOMER, 'vi'));
  const { providerOrderCode } = bed.gateway.created.at(-1)!;
  const transactions = [providerTransaction(newReference(), AMOUNT)];
  await commandBus.execute(
    new RecordProviderPaymentCommand({
      providerOrderCode,
      amountVnd: AMOUNT,
      transactions,
      verifiedBy: 'payos_webhook',
    }),
  );
  await bed.orders.change(id, { isOpen: false, isCancelled: true });
  await bed.sequelize.query('TRUNCATE outbox.messages');
  return id;
};
const account = { bank: '970436', number: '0071000123456', holder: 'NGUYEN VAN KHACH' };
/** A refund somebody asked for and nobody approved. */
const addRefund = async (actor = customer): Promise<{ readonly orderId: number; readonly refundId: number }> => {
  const orderId = await addCancelledOrder();
  const path = actor === customer ? `orders/${orderId}/refunds` : `admin/orders/${orderId}/refunds`;
  const { body } = await send(path, actor, { amountVnd: AMOUNT, reason: 'Changed my mind', account }).expect(200);
  return { orderId, refundId: (body as IRefundView).id };
};
const proof = (externalReference = newReference()) => ({ externalReference, photoIds: [bed.photos.upload(OWNER)] });
const confirm = (refundId: number, body: object = proof(), actor = owner, key?: string) =>
  send(`admin/refunds/${refundId}/confirmation`, actor, body, key);
const ledgerRefunds = (orderId: number) =>
  select(
    `SELECT amount_vnd, external_reference, actor_user_id FROM payments.order_prepayment
      WHERE order_id = :id AND kind = 'refund'`,
    orderId,
  );
const stored = async (refundId: number) =>
  (await select('SELECT status, details FROM refunds.money_operation WHERE id = :id', refundId))[0]!;
const audited = (refundId: number) =>
  select(
    `SELECT actor_type, actor_user_id, action, outcome, diff, request_id FROM audit.audit_event
      WHERE entity_type = 'refund' AND entity_id = :id::text`,
    refundId,
  );
/** Sets what payOS said about the refund, as an earlier payout left it. */
const setPayout = (refundId: number, state: string) =>
  bed.sequelize.query(
    `UPDATE refunds.money_operation SET status = 'approved', approved_by_user_id = ${REVIEWER},
        details = jsonb_set(details, '{payout}', :payout::jsonb) WHERE id = :refundId`,
    { replacements: { refundId, payout: JSON.stringify({ referenceId: 'MU-RF', state }) } },
  );

describe('the owner', () => {
  it('approves and completes a refund at once, for the whole amount', async () => {
    const { orderId, refundId } = await addRefund();
    const body = proof();
    const photos = [{ id: body.photoIds[0], sha256: `sha-of-photo-${body.photoIds[0]}` }];
    const { externalReference } = body;
    // An amount in the request changes nothing.
    const answer = await confirm(refundId, { ...body, amountVnd: 1 }).expect(200);
    expect(answer.body).toMatchObject({
      status: 'completed',
      amountVnd: AMOUNT,
      approvedByUserId: OWNER,
      externalReference,
      history: [
        { action: 'requested', by: CUSTOMER },
        { action: 'approved', by: OWNER },
        { action: 'owner_confirmed', by: OWNER, reference: externalReference, photos },
      ],
    });
    expect(await ledgerRefunds(orderId)).toEqual([
      { amount_vnd: AMOUNT, external_reference: externalReference, actor_user_id: OWNER },
    ]);
    const facts = { purpose: 'purchase_refund', entityId: orderId, amountVnd: AMOUNT, externalReference };
    expect(await bed.publishedEvents()).toContainEqual({
      type: 'refunds.RefundCompleted.v1',
      refundId,
      ...facts,
      verifiedBy: 'owner',
    });
    expect(await audited(refundId)).toEqual([
      {
        actor_type: 'user',
        actor_user_id: OWNER,
        action: 'refunds.confirmByOwner',
        outcome: 'success',
        diff: { ...facts, accountHash: expect.any(String) as string, photos },
        request_id: expect.any(String) as string,
      },
    ]);
  });

  it('may confirm a refund the owner asked for, and one another admin approved', async () => {
    const own = await addRefund(owner);
    await confirm(own.refundId).expect(200);

    const { refundId } = await addRefund();
    const decision = { isApproved: true, reason: 'Checked', expectedVersion: 0 };
    await send(`admin/refunds/${refundId}/decision`, finance, decision).expect(200);
    const answer = await confirm(refundId).expect(200);
    expect(answer.body).toMatchObject({ status: 'completed', approvedByUserId: REVIEWER });
  });

  it('still needs a second person to approve without paying', async () => {
    const { refundId } = await addRefund(owner);
    const decision = { isApproved: true, reason: 'Me', expectedVersion: 0 };
    const answer = await send(`admin/refunds/${refundId}/decision`, owner, decision).expect(403);
    expect(answer.body).toMatchObject({ reason: 'SECOND_APPROVER_REQUIRED' });
  });
});

describe('nobody else', () => {
  it.each([
    ['an admin without the finance scope', 403, signedInAs({ userId: 8, role: 'ADMIN' })],
    ['staff', 403, signedInAs({ userId: 8, role: 'STAFF', scopes: ['finance'] })],
    ['the customer', 403, customer],
    ['someone who is not signed in', 401, {}],
  ])('may confirm: %s', async (_, status, actor) => {
    const { orderId, refundId } = await addRefund();
    await confirm(refundId, proof(), actor).expect(status);
    expect(await stored(refundId)).toMatchObject({ status: 'requested' });
    expect(await ledgerRefunds(orderId)).toEqual([]);
  });
});

describe('a confirmation', () => {
  it.each([
    ['no photo', () => ({ ...proof(), photoIds: [] })],
    ['no list of photos', () => ({ externalReference: newReference() })],
    ['the same photo twice', () => ({ ...proof(), photoIds: [1, 1] })],
    ['no bank reference', () => ({ photoIds: [bed.photos.upload(OWNER)] })],
    ['a bank reference that is too short', () => proof('FT1')],
  ])('is refused with %s', async (_, body) => {
    const { refundId } = await addRefund();
    await confirm(refundId, body()).expect(400);
    expect(await stored(refundId)).toMatchObject({ status: 'requested' });
  });

  it('is refused with a photo of somebody else or of another refund', async () => {
    const { refundId } = await addRefund();
    const theirs = bed.photos.upload(REVIEWER);
    await confirm(refundId, { externalReference: newReference(), photoIds: [theirs] }).expect(404);

    const used = proof();
    await confirm(refundId, used).expect(200);
    const other = await addRefund();
    await confirm(other.refundId, { ...used, externalReference: newReference() }).expect(404);
    expect(await stored(other.refundId)).toMatchObject({ status: 'requested' });
  });

  it.each(['', 'PAYOS-'])('is refused with a transfer that is in a ledger already (%s)', async (prefix) => {
    const { refundId, orderId } = await addRefund();
    const [payment] = await select(
      `SELECT external_reference FROM payments.order_prepayment WHERE order_id = :id AND kind = 'receipt'`,
      orderId,
    );
    const known = (payment!.external_reference as string).replace('PAYOS-', prefix);
    const answer = await confirm(refundId, proof(known)).expect(409);
    expect(answer.body).toMatchObject({ reason: 'PAYMENT_REFERENCE_REUSED' });
    expect(await stored(refundId)).toMatchObject({ status: 'requested' });
    expect(await audited(refundId)).toEqual([]);
  });

  it('counts once when it is sent twice, with the same key, another key, or at the same time', async () => {
    const { orderId, refundId } = await addRefund();
    const body = proof();
    const [first, second] = await Promise.all([confirm(refundId, body), confirm(refundId, body)]);
    expect([first.status, second.status]).toEqual([200, 200]);
    await confirm(refundId, body, owner, 'the-same-key').expect(200);
    await confirm(refundId, body, owner, 'the-same-key').expect(200);
    expect(await ledgerRefunds(orderId)).toHaveLength(1);
    expect(await audited(refundId)).toHaveLength(1);
    const events = (await bed.publishedEvents()) as { type: string }[];
    expect(events.filter(({ type }) => type === 'refunds.RefundCompleted.v1')).toHaveLength(1);

    const another = await confirm(refundId).expect(409);
    expect(another.body).toMatchObject({ code: 'conflict' });
  });

  it('is final: the database refuses to change or delete it', async () => {
    const { refundId } = await addRefund();
    await confirm(refundId).expect(200);
    const change = (statement: string) =>
      bed.sequelize.query(statement, { replacements: { refundId } }) as Promise<unknown>;
    await expect(
      change(`UPDATE refunds.money_operation SET details = details - 'history' WHERE id = :refundId`),
    ).rejects.toThrow('A completed refund is final');
    await expect(change('DELETE FROM refunds.money_operation WHERE id = :refundId')).rejects.toThrow('append-only');
  });

  it.each(['SUBMITTING', 'RECEIVED', 'PROCESSING', 'ON_HOLD', 'SUCCEEDED', 'REVERSED'])(
    'is refused while payOS may have sent the money (%s)',
    async (state) => {
      const { orderId, refundId } = await addRefund();
      await setPayout(refundId, state);
      const answer = await confirm(refundId).expect(409);
      expect(answer.body).toMatchObject({ reason: 'PAYOUT_OPEN' });
      expect(await ledgerRefunds(orderId)).toEqual([]);
    },
  );

  it('is refused for a refund that was rejected', async () => {
    const { refundId } = await addRefund();
    const decision = { isApproved: false, reason: 'Wrong account', expectedVersion: 0 };
    await send(`admin/refunds/${refundId}/decision`, finance, decision).expect(200);
    await confirm(refundId).expect(409);
  });
});

it('shows the customer neither the photo nor who confirmed', async () => {
  const orderId = await addCancelledOrder();
  const asked = { amountVnd: AMOUNT, reason: 'Changed my mind', account };
  const { body } = await send(`orders/${orderId}/refunds`, customer, asked, 'customer-key').expect(200);
  const { id } = body as IRefundView;
  await confirm(id).expect(200);
  const again = await send(`orders/${orderId}/refunds`, customer, asked, 'customer-key').expect(200);
  expect(Object.keys(again.body as object).toSorted()).toEqual(['amountVnd', 'createdAt', 'id', 'status']);
  await request(bed.app.getHttpServer()).get('/api/v1/admin/refunds').set(customer).expect(403);
});

it('sends no money on any path, job or button, though a payout account is configured', async () => {
  const requests = vi.spyOn(bed.payoutGateway, 'create');
  // The job, the button "refund to the paying account", an approval, and the button that pays an approved refund.
  const waiting = await addCancelledOrder();
  await facade.processRefunds();
  const page = await request(bed.app.getHttpServer()).get('/api/v1/admin/refunds').set(finance).expect(200);
  expect(page.body).toMatchObject({ isManual: true, isPayoutEnabled: false, isAutomatic: false });
  expect((page.body as { refunds: IRefundView[] }).refunds[0]).toMatchObject({
    entityId: waiting,
    status: 'requested',
  });

  const orderId = await addCancelledOrder();
  const toSource = await send(`admin/orders/${orderId}/refund-to-source`, finance).expect(200);
  expect(toSource.body).toMatchObject({ status: 'requested', isAutomatic: false });

  const { refundId } = await addRefund();
  const decision = { isApproved: true, reason: 'Checked', expectedVersion: 0 };
  await send(`admin/refunds/${refundId}/decision`, finance, decision).expect(200);
  for (const actor of [finance, owner]) {
    const answer = await send(`admin/refunds/${refundId}/payout`, actor, { expectedVersion: 1 }).expect(503);
    expect(answer.body).toMatchObject({ reason: 'PAYOUT_NOT_CONFIGURED' });
  }

  // Approved by the policy before the owner chose to pay by hand: it goes back to a person.
  const earlier = await addRefund();
  await bed.sequelize.query(
    `UPDATE refunds.money_operation SET status = 'approved',
        details = jsonb_set(details, '{autoApproval}', '{"policy": "refund_to_source_v1"}') WHERE id = :id`,
    { replacements: { id: earlier.refundId } },
  );
  await facade.processRefunds();
  expect(await stored(earlier.refundId)).toMatchObject({ status: 'requested' });
  await confirm(earlier.refundId).expect(200);

  expect(requests).not.toHaveBeenCalled();
  expect(bed.payoutGateway.sent).toEqual([]);
});
