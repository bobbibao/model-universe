import { CommandBus } from '@nestjs/cqrs';
import { QueryTypes } from 'sequelize';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { providerTransaction } from '#test/fakes/fake-payment-gateway.js';
import { createPaymentsTestbed } from '#test/fakes/payments-testbed.js';
import { signedInAs } from '#test/support/fake-actor.resolver.js';
import { CreatePaymentLinkCommand } from '#modules/sales/payments/application/commands/create-payment-link/create-payment-link.command.js';
import { RecordProviderPaymentCommand } from '#modules/sales/payments/application/commands/record-provider-payment/record-provider-payment.command.js';
import { RefundToSourceCommand } from '#modules/sales/refunds/application/commands/refund-to-source/refund-to-source.command.js';
import type { IProviderTransaction } from '#modules/sales/payments/application/ports/payment-gateway.interface.js';
import {
  type IRefundOptions,
  REFUND_OPTIONS,
} from '#modules/sales/refunds/application/ports/refund-options.interface.js';
import {
  type IRefundRepository,
  REFUND_REPOSITORY,
} from '#modules/sales/refunds/application/ports/refund.repository.interface.js';
import { AutomaticPayoutSender } from '#modules/sales/refunds/application/services/automatic-payout.sender.js';
import { Refund } from '#modules/sales/refunds/domain/refund.entity.js';
import type { IRefundPage } from '#modules/sales/refunds/application/queries/list-refunds/list-refunds.query.js';
import type { IRefundView } from '#modules/sales/refunds/application/queries/refund.view.js';
import { RefundsFacade } from '#modules/sales/refunds/index.js';

const CUSTOMER = 1;
const customer = signedInAs({ userId: CUSTOMER, role: 'USER' });
const staff = signedInAs({ userId: 8, role: 'STAFF', scopes: ['finance'] });
const adminWithoutFinance = signedInAs({ userId: 9, role: 'ADMIN' });
const finance = signedInAs({ userId: 9, role: 'ADMIN', scopes: ['finance'] });
const reviewer = signedInAs({ userId: 10, role: 'ADMIN', scopes: ['finance'] });

let bed: Awaited<ReturnType<typeof createPaymentsTestbed>>;
let commandBus: CommandBus;
let facade: RefundsFacade;
beforeAll(async () => {
  vi.stubEnv('REFUND_PAYOUT_WAY', 'payos');
  bed = await createPaymentsTestbed();
  commandBus = bed.app.get(CommandBus);
  facade = bed.app.get(RefundsFacade);
  await bed.sequelize.query(`INSERT INTO identity."user"
      (id, email, password_hash, first_name, last_name, created_at, updated_at)
    VALUES (10, '10@test.example', '-', 'Test', 'Reviewer', now(), now())`);
});
afterAll(() => bed.app.close());
beforeEach(async () => {
  bed.payoutGateway.reset();
  setAutomatic(true);
  // Every test starts with nothing to refund and its own daily limit.
  await bed.sequelize.query('UPDATE public.fake_payable SET is_cancelled = false');
  await bed.sequelize.query('ALTER TABLE refunds.money_operation DISABLE TRIGGER money_operation_protected');
  await bed.sequelize.query('DELETE FROM refunds.money_operation');
  await bed.sequelize.query('ALTER TABLE refunds.money_operation ENABLE TRIGGER money_operation_protected');
  await bed.sequelize.query('TRUNCATE outbox.messages');
});
afterEach(() => vi.useRealTimers());

const setAutomatic = (isAutomatic: boolean) =>
  Object.assign(bed.app.get<IRefundOptions>(REFUND_OPTIONS), { isAutomatic });

let sequence = Date.now();
const newReference = () => `FT${sequence++}`;
/** An order whose upfront amount arrived from one account through payOS. */
const addPaidOrder = async (amountVnd: number, payer: Partial<IProviderTransaction> = {}): Promise<number> => {
  const id = await bed.orders.add({ totalVnd: 10_000_000, upfrontDueVnd: amountVnd });
  await commandBus.execute(new CreatePaymentLinkCommand({ type: 'order', id }, CUSTOMER, 'vi'));
  const { providerOrderCode } = bed.gateway.created.at(-1)!;
  const transactions = [{ ...providerTransaction(newReference(), amountVnd), ...payer }];
  await commandBus.execute(
    new RecordProviderPaymentCommand({ providerOrderCode, amountVnd, transactions, verifiedBy: 'payos_webhook' }),
  );
  return id;
};
const addCancelledOrder = async (amountVnd: number, payer?: Partial<IProviderTransaction>): Promise<number> => {
  const id = await addPaidOrder(amountVnd, payer);
  await bed.orders.change(id, { isOpen: false, isCancelled: true });
  await bed.sequelize.query('TRUNCATE outbox.messages');
  return id;
};
const select = (sql: string, id: number) =>
  bed.sequelize.query<Record<string, unknown>>(sql, { replacements: { id }, type: QueryTypes.SELECT });
const ledgerRefunds = (orderId: number) =>
  select(
    `SELECT amount_vnd, external_reference, actor_user_id FROM payments.order_prepayment
      WHERE order_id = :id AND kind = 'refund'`,
    orderId,
  );
const get = (path: string, actor: Record<string, string>) =>
  request(bed.app.getHttpServer()).get(`/api/v1/admin/${path}`).set(actor);
const post = (path: string, actor: Record<string, string>, body: object = {}) =>
  request(bed.app.getHttpServer())
    .post(`/api/v1/admin/${path}`)
    .set({ ...actor, 'Idempotency-Key': `payout-key-${sequence++}` })
    .send(body);
const page = async () => (await get('refunds', finance).expect(200)).body as IRefundPage;
const refundsOf = async (orderId: number) => (await page()).refunds.filter(({ entityId }) => entityId === orderId);
const refundOf = async (orderId: number): Promise<IRefundView> => {
  const refunds = await refundsOf(orderId);
  expect(refunds).toHaveLength(1);
  return refunds[0]!;
};
const approve = async (refund: IRefundView): Promise<IRefundView> => {
  const decision = { isApproved: true, reason: 'Checked', expectedVersion: refund.version };
  return (await post(`refunds/${refund.id}/decision`, reviewer, decision).expect(200)).body as IRefundView;
};
const sendPayout = ({ id, version }: IRefundView, actor = reviewer) =>
  post(`refunds/${id}/payout`, actor, { expectedVersion: version });
const problems = async () =>
  (await bed.publishedEvents()).filter((event) => (event as { type: string }).type.includes('NeedsAttention'));

describe('the minute job', () => {
  it('gives the money of a cancelled order back to the paying account, exactly once', async () => {
    const orderId = await addCancelledOrder(400_000);
    await facade.processRefunds();
    await facade.processRefunds();
    const refund = await refundOf(orderId);
    expect(refund).toMatchObject({
      status: 'completed',
      amountVnd: 400_000,
      isAutomatic: true,
      requestedByUserId: CUSTOMER,
      approvedByUserId: null,
      paidFrom: { maskedAccount: '••••6789', bankName: 'MB BANK', paidVnd: 400_000 },
      payout: { state: 'SUCCEEDED' },
    });
    expect(bed.payoutGateway.sent).toMatchObject([
      { amountVnd: 400_000, bankBin: '970422', accountNumber: '0123456789', description: `MU hoan tien ${refund.id}` },
    ]);
    const { providerId } = bed.payoutGateway.sent[0]!;
    const externalReference = `PAYOS:TX-${providerId.toUpperCase()}`;
    expect(await ledgerRefunds(orderId)).toEqual([
      { amount_vnd: 400_000, external_reference: externalReference, actor_user_id: CUSTOMER },
    ]);
    const facts = { refundId: refund.id, purpose: 'purchase_refund', entityId: orderId, amountVnd: 400_000 };
    expect(await bed.publishedEvents()).toEqual([
      { type: 'refunds.RefundDecided.v1', ...facts, isApproved: true },
      { type: 'refunds.RefundCompleted.v1', ...facts, externalReference, verifiedBy: 'payos_signed_api' },
    ]);
  });

  it('pays once when two workers run together', async () => {
    const orderIds = [await addCancelledOrder(100_000), await addCancelledOrder(150_000)];
    await Promise.all([facade.processRefunds(), facade.processRefunds()]);
    await facade.processRefunds();
    expect(bed.payoutGateway.sent).toHaveLength(2);
    for (const orderId of orderIds) {
      expect((await refundOf(orderId)).status).toBe('completed');
      expect(await ledgerRefunds(orderId)).toHaveLength(1);
    }
    expect(await problems()).toEqual([]);
  });

  it('lets a person decide above 2,000,000 VND, and pays the same account', async () => {
    const orderId = await addCancelledOrder(2_000_001);
    await facade.processRefunds();
    const refund = await refundOf(orderId);
    expect(refund).toMatchObject({ status: 'requested', isAutomatic: false, payout: null });
    expect(bed.payoutGateway.sent).toEqual([]);
    expect(await bed.publishedEvents()).toMatchObject([{ type: 'refunds.RefundRequested.v1', isByCustomer: false }]);

    const approved = await approve(refund);
    // Approved by a person, sent by a person.
    await facade.processRefunds();
    expect(bed.payoutGateway.sent).toEqual([]);
    const paid = await sendPayout(approved);
    expect(paid.status).toBe(200);
    expect(paid.body).toMatchObject({ status: 'completed', payout: { state: 'SUCCEEDED' } });
    expect(bed.payoutGateway.sent).toMatchObject([{ amountVnd: 2_000_001, accountNumber: '0123456789' }]);
  });

  it('stops by itself at 10,000,000 VND a day, and goes on the next day', async () => {
    const orderIds: number[] = [];
    for (let count = 0; count < 6; count++) orderIds.push(await addCancelledOrder(2_000_000));
    await facade.processRefunds();
    const statuses = await Promise.all(orderIds.map(async (id) => (await refundOf(id)).status));
    expect(statuses).toEqual([...Array<string>(5).fill('completed'), 'requested']);
    expect(bed.payoutGateway.sent).toHaveLength(5);

    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 24 * 3_600_000 });
    const tomorrow = await addCancelledOrder(2_000_000);
    await facade.processRefunds();
    expect((await refundOf(tomorrow)).status).toBe('completed');
  });

  it('keeps the daily limit when refunds of different orders are started together', async () => {
    const orderIds: number[] = [];
    for (let count = 0; count < 6; count++) orderIds.push(await addCancelledOrder(2_000_000));
    const answers = await Promise.all(orderIds.map((id) => post(`orders/${id}/refund-to-source`, finance)));
    expect(answers.map(({ body }) => (body as IRefundView).isAutomatic).filter(Boolean)).toHaveLength(5);
    expect(bed.payoutGateway.sent).toHaveLength(5);
  });

  it.each<[string, Partial<IProviderTransaction>]>([
    ['missing_account', { accountNumber: null }],
    ['missing_account', { bankBin: null }],
  ])('leaves the money to staff: %s', async (obstacle, payer) => {
    const orderId = await addCancelledOrder(300_000, payer);
    await facade.processRefunds();
    expect(await refundsOf(orderId)).toEqual([]);
    const preview = await get(`orders/${orderId}/refund-to-source`, finance);
    expect(preview.body).toMatchObject({ obstacle, amountVnd: 300_000, account: null, isAutomatic: false });
  });

  it('leaves an order alone when the shop keeps a part, and when a refund exists', async () => {
    const withFee = await addCancelledOrder(300_000);
    await bed.orders.change(withFee, { cancellationFeeVnd: 50_000 });
    const asked = await addCancelledOrder(300_000);
    await post(`orders/${asked}/refunds`, finance, {
      amountVnd: 300_000,
      reason: 'Khách nhờ',
      account: { bank: '970436', number: '0071000123456', holder: 'NGUYEN VAN B' },
    }).expect(200);
    await facade.processRefunds();
    expect(await refundsOf(withFee)).toEqual([]);
    expect(await refundOf(asked)).toMatchObject({ status: 'requested', paidFrom: null });
    expect(bed.payoutGateway.sent).toEqual([]);
    for (const [orderId, obstacle] of [
      [withFee, 'cancellation_fee'],
      [asked, 'existing_refund'],
    ] as const) {
      expect((await get(`orders/${orderId}/refund-to-source`, finance)).body).toMatchObject({ obstacle });
      const refused = await post(`orders/${orderId}/refund-to-source`, finance);
      expect(refused.status).toBe(409);
      expect(refused.body).toMatchObject({ reason: 'REFUND_TO_SOURCE_UNAVAILABLE' });
    }
  });

  it('looks again after an hour at an order it could not refund, not every minute', async () => {
    const orderId = await addCancelledOrder(300_000);
    await bed.orders.change(orderId, { prepaidVnd: 300_001 });
    await facade.processRefunds();
    expect(await refundsOf(orderId)).toEqual([]);
    await bed.orders.change(orderId, { prepaidVnd: 300_000 });
    await facade.processRefunds();
    expect(await refundsOf(orderId)).toEqual([]);
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 61 * 60_000 });
    await facade.processRefunds();
    expect((await refundOf(orderId)).status).toBe('completed');
  });
});

describe('the switch of the owner', () => {
  it('off: refunds wait for a person, and nothing is sent', async () => {
    setAutomatic(false);
    const orderId = await addCancelledOrder(200_000);
    await facade.processRefunds();
    expect(await refundOf(orderId)).toMatchObject({ status: 'requested', isAutomatic: false });
    expect(await page()).toMatchObject({ isPayoutEnabled: true, isAutomatic: false });
    expect(bed.payoutGateway.sent).toEqual([]);
  });

  it('off: a refund that was approved before and not sent goes back to review, for good', async () => {
    const orderId = await addCancelledOrder(200_000);
    bed.payoutGateway.isEnabled = false;
    await facade.processRefunds();
    // As if the process stopped after the approval of the policy.
    const { id } = await refundOf(orderId);
    await bed.sequelize.query(
      `UPDATE refunds.money_operation SET status = 'approved',
         details = details || '{"autoApproval": {"policy": "refund_to_source_v1", "at": "2026-12-23T00:00:00.000Z",
           "perRefundCapVnd": 2000000, "dailyCapVnd": 10000000, "autoTodayBeforeVnd": 0}}' WHERE id = :id`,
      { replacements: { id } },
    );
    bed.payoutGateway.isEnabled = true;
    setAutomatic(false);
    await facade.processRefunds();
    const returned = await refundOf(orderId);
    expect(returned).toMatchObject({ status: 'requested', isAutomatic: false, payout: null });
    expect(returned.history.at(-1)).toMatchObject({ action: 'returned_to_review' });
    expect(await problems()).toMatchObject([{ problem: 'returned_to_review', refundId: id }]);

    setAutomatic(true);
    await facade.processRefunds();
    expect(bed.payoutGateway.sent).toEqual([]);
    expect((await sendPayout(await approve(returned))).body).toMatchObject({ status: 'completed' });
    expect(bed.payoutGateway.sent).toHaveLength(1);
  });

  it('on: a refund that was approved before the process stopped is sent by the next run', async () => {
    const orderId = await addCancelledOrder(200_000);
    bed.payoutGateway.isEnabled = false;
    await facade.processRefunds();
    await bed.sequelize.query(
      `UPDATE refunds.money_operation SET status = 'approved',
         details = details || '{"autoApproval": {"policy": "refund_to_source_v1"}}' WHERE entity_id = :orderId`,
      { replacements: { orderId } },
    );
    await facade.processRefunds();
    expect(await refundOf(orderId)).toMatchObject({ status: 'approved', payout: null });
    bed.payoutGateway.isEnabled = true;
    await facade.processRefunds();
    expect((await refundOf(orderId)).status).toBe('completed');
  });
});

describe('payOS', () => {
  it('without its keys lets nothing be approved by the policy', async () => {
    bed.payoutGateway.isEnabled = false;
    const orderId = await addCancelledOrder(200_000);
    const preview = await get(`orders/${orderId}/refund-to-source`, finance);
    expect(preview.body).toMatchObject({ obstacle: null, isAutomatic: false });
    const refund = (await post(`orders/${orderId}/refund-to-source`, finance).expect(200)).body as IRefundView;
    expect(refund).toMatchObject({ status: 'requested', isAutomatic: false });
    const refused = await sendPayout(await approve(refund));
    expect(refused.status).toBe(503);
    expect(refused.body).toMatchObject({ reason: 'PAYOUT_NOT_CONFIGURED' });
    expect((await refundOf(orderId)).payout).toBeNull();
  });

  it('did not answer: the outcome is asked for later, and the money never sent again', async () => {
    const lost = await addCancelledOrder(100_000);
    const next = await addCancelledOrder(200_000);
    bed.payoutGateway.next = 'lost';
    await facade.processRefunds();
    // The one behind it does not wait.
    expect(await refundOf(lost)).toMatchObject({ status: 'approved', payout: { state: 'SUBMITTING' } });
    expect((await refundOf(next)).status).toBe('completed');
    expect(await problems()).toMatchObject([{ problem: 'payout_unconfirmed', entityId: lost }]);
    expect(await ledgerRefunds(lost)).toEqual([]);

    await facade.processRefunds();
    expect((await refundOf(lost)).status).toBe('completed');
    expect(bed.payoutGateway.sent).toHaveLength(2);
    expect(await ledgerRefunds(lost)).toHaveLength(1);
  });

  it('did not answer: staff who send it again do not pay twice', async () => {
    const orderId = await addCancelledOrder(200_000);
    bed.payoutGateway.next = 'lost';
    await facade.processRefunds();
    expect((await sendPayout(await refundOf(orderId))).body).toMatchObject({ status: 'completed' });
    expect(bed.payoutGateway.sent).toHaveLength(1);
  });

  it('is asked by one worker: another one that comes late neither sends nor raises an alarm', async () => {
    const orderId = await addCancelledOrder(200_000);
    bed.payoutGateway.duringCreate = async () => {
      const refund = await bed.app.get<IRefundRepository>(REFUND_REPOSITORY).find((await refundOf(orderId)).id);
      const asItWasBefore = Refund.restore({ ...refund!.props, version: 0, payout: null });
      await bed.app.get(AutomaticPayoutSender).send(asItWasBefore);
    };
    await facade.processRefunds();
    expect((await refundOf(orderId)).status).toBe('completed');
    expect(bed.payoutGateway.sent).toHaveLength(1);
    expect(await problems()).toEqual([]);
  });

  it('refused transfers do not use up the daily limit', async () => {
    bed.payoutGateway.state = 'FAILED';
    for (let count = 0; count < 5; count++) await addCancelledOrder(2_000_000);
    await facade.processRefunds();
    expect(bed.payoutGateway.sent).toHaveLength(5);
    bed.payoutGateway.state = 'SUCCEEDED';
    const orderId = await addCancelledOrder(2_000_000);
    await facade.processRefunds();
    expect(await refundOf(orderId)).toMatchObject({ status: 'completed', isAutomatic: true });
  });

  it('did not take the request: only a person sends it again, with the same reference', async () => {
    const orderId = await addCancelledOrder(200_000);
    bed.payoutGateway.next = 'refused';
    await facade.processRefunds();
    await facade.processRefunds();
    expect(bed.payoutGateway.sent).toEqual([]);
    const refund = await refundOf(orderId);
    const check = await post(`refunds/${refund.id}/payout/check`, finance);
    expect(check.status).toBe(409);
    expect(check.body).toMatchObject({ reason: 'PAYOUT_NOT_FOUND' });
    expect((await sendPayout(refund)).body).toMatchObject({ status: 'completed' });
    expect(bed.payoutGateway.sent).toMatchObject([{ referenceId: refund.payout!.referenceId }]);
  });

  it('is still working on it: the refund stays open until payOS reports the end', async () => {
    const orderId = await addCancelledOrder(200_000);
    bed.payoutGateway.state = 'PROCESSING';
    await facade.processRefunds();
    await facade.processRefunds();
    expect(await refundOf(orderId)).toMatchObject({ status: 'approved', payout: { state: 'PROCESSING' } });
    expect(await ledgerRefunds(orderId)).toEqual([]);
    bed.payoutGateway.state = 'SUCCEEDED';
    const { id } = await refundOf(orderId);
    const checks = await Promise.all([1, 2].map(() => post(`refunds/${id}/payout/check`, finance)));
    expect(checks.map(({ body }) => (body as IRefundView).status)).toContain('completed');
    expect((await refundOf(orderId)).status).toBe('completed');
    expect(await ledgerRefunds(orderId)).toHaveLength(1);
    expect(bed.payoutGateway.sent).toHaveLength(1);
  });

  it('refused the transfer: the shop still owes it, and only staff start another refund', async () => {
    const orderId = await addCancelledOrder(200_000);
    bed.payoutGateway.state = 'FAILED';
    await facade.processRefunds();
    const failed = await refundOf(orderId);
    expect(failed).toMatchObject({ status: 'rejected', payout: { state: 'FAILED' } });
    expect(await problems()).toMatchObject([{ problem: 'payout_failed', refundId: failed.id, detail: 'FAILED' }]);
    expect(await ledgerRefunds(orderId)).toEqual([]);
    await facade.processRefunds();
    expect(await refundsOf(orderId)).toHaveLength(1);

    bed.payoutGateway.state = 'SUCCEEDED';
    const again = await post(`orders/${orderId}/refund-to-source`, finance);
    expect(again.body).toMatchObject({ status: 'completed', isAutomatic: true });
    expect(bed.payoutGateway.sent).toHaveLength(2);
    expect(await ledgerRefunds(orderId)).toHaveLength(1);
  });

  it.each([{ amountVnd: 200_001 }, { accountNumber: '999999' }])(
    'reports another transfer than the approved one: nothing is booked (%o)',
    async (changed) => {
      const orderId = await addCancelledOrder(200_000);
      bed.payoutGateway.report = ({ transfers, ...payout }) => ({
        ...payout,
        transfers: transfers.map((transfer) => ({ ...transfer, ...changed })),
      });
      await facade.processRefunds();
      expect(await refundOf(orderId)).toMatchObject({ status: 'approved', payout: { state: 'SUBMITTING' } });
      expect(await problems()).toMatchObject([{ problem: 'payout_unconfirmed' }]);
      expect(await ledgerRefunds(orderId)).toEqual([]);
    },
  );
});

it('cannot be confirmed by hand while refunds are paid through payOS', async () => {
  const orderId = await addCancelledOrder(3_000_000);
  const { id } = (await post(`orders/${orderId}/refund-to-source`, finance).expect(200)).body as IRefundView;
  const owner = signedInAs({ userId: 9, role: 'ADMIN', isOwner: true, scopes: ['finance'] });
  const proof = { externalReference: newReference(), photoIds: [bed.photos.upload(9)] };
  const answer = await post(`refunds/${id}/confirmation`, owner, proof).expect(409);
  expect(answer.body).toMatchObject({ reason: 'MANUAL_REFUNDS_OFF' });
});

describe('staff', () => {
  it('who start a refund cannot approve it', async () => {
    const orderId = await addCancelledOrder(3_000_000);
    const refund = (await post(`orders/${orderId}/refund-to-source`, finance).expect(200)).body as IRefundView;
    const decision = { isApproved: true, reason: 'Me', expectedVersion: 0 };
    const refused = await post(`refunds/${refund.id}/decision`, finance, decision);
    expect(refused.body).toMatchObject({ reason: 'SECOND_APPROVER_REQUIRED' });
    expect((await approve(refund)).status).toBe('approved');
  });

  it('see what would happen before they start it', async () => {
    const orderId = await addCancelledOrder(1_500_000);
    const preview = await get(`orders/${orderId}/refund-to-source`, finance);
    expect(preview.body).toEqual({
      amountVnd: 1_500_000,
      obstacle: null,
      account: { bankName: 'MB BANK', maskedAccount: '••••6789', accountName: 'NGUYEN VAN A' },
      isAutomatic: true,
      perRefundCapVnd: 2_000_000,
      dailyLeftVnd: 10_000_000,
    });
    expect(await refundsOf(orderId)).toEqual([]);
  });

  it('send once when two of them press together, and never when nobody approved', async () => {
    const orderId = await addCancelledOrder(3_000_000);
    const refund = (await post(`orders/${orderId}/refund-to-source`, finance).expect(200)).body as IRefundView;
    expect((await sendPayout(refund)).status).toBe(409);
    const approved = await approve(refund);
    // The second press comes while payOS has the first and did not answer yet.
    let second: number | undefined;
    bed.payoutGateway.duringCreate = async () => {
      second = (await sendPayout(approved, finance)).status;
    };
    expect((await sendPayout(approved)).status).toBe(200);
    expect(second).toBe(409);
    // Who presses after that learns that it is done.
    expect((await sendPayout(approved, finance)).body).toMatchObject({ status: 'completed' });
    const together = await Promise.all([sendPayout(approved), sendPayout(approved, finance)]);
    expect(together.map(({ status }) => status)).toEqual([200, 200]);
    expect(bed.payoutGateway.sent).toHaveLength(1);
  });

  it('cannot send what the shop no longer owes', async () => {
    const orderId = await addCancelledOrder(3_000_000);
    const refund = (await post(`orders/${orderId}/refund-to-source`, finance).expect(200)).body as IRefundView;
    const approved = await approve(refund);
    await bed.orders.change(orderId, { prepaidVnd: 2_999_999 });
    expect((await sendPayout(approved)).body).toMatchObject({ reason: 'REFUND_AMOUNT' });
    await bed.orders.change(orderId, { prepaidVnd: 3_000_000, isCancelled: false });
    expect((await sendPayout(approved)).status).toBe(409);
    expect(bed.payoutGateway.sent).toEqual([]);
  });

  it('without the finance scope, and customers, reach none of it', async () => {
    const orderId = await addCancelledOrder(200_000);
    for (const [actor, status] of [
      [{}, 401],
      [customer, 403],
      [staff, 403],
      [adminWithoutFinance, 403],
    ] as const) {
      expect((await get(`orders/${orderId}/refund-to-source`, actor)).status).toBe(status);
      expect((await post(`orders/${orderId}/refund-to-source`, actor)).status).toBe(status);
      expect((await post('refunds/1/payout', actor, { expectedVersion: 0 })).status).toBe(status);
      expect((await post('refunds/1/payout/check', actor)).status).toBe(status);
    }
    expect(await refundsOf(orderId)).toEqual([]);
  });

  it('get a plain answer for an open order and an unknown refund', async () => {
    const open = await addPaidOrder(200_000);
    expect((await get(`orders/${open}/refund-to-source`, finance)).status).toBe(409);
    await expect(commandBus.execute(new RefundToSourceCommand('purchase_refund', open, null))).rejects.toThrow(
      'Cancel the order',
    );
    expect((await post('refunds/2000000000/payout', finance, { expectedVersion: 0 })).status).toBe(404);
    expect((await post('refunds/2000000000/payout/check', finance)).status).toBe(404);
  });
});
