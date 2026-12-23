import { CommandBus } from '@nestjs/cqrs';
import { QueryTypes } from 'sequelize';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { BANK_SIGNING_SECRET, signedConfirmation } from '#test/fakes/bank-confirmation.js';
import { createPaymentsTestbed } from '#test/fakes/payments-testbed.js';
import { ConfirmRefundCommand } from '#modules/sales/refunds/application/commands/confirm-refund/confirm-refund.command.js';
import { RecordVerifiedTransferCommand } from '#modules/sales/payments/application/commands/record-verified-transfer/record-verified-transfer.command.js';
import type { IBankPayout, RefundPurpose, RefundStatus } from '#modules/sales/refunds/domain/refund.entity.js';
import {
  type IPaidRefund,
  type IRefundLiability,
  type IRefundSource,
  RefundsFacade,
} from '#modules/sales/refunds/index.js';

const CUSTOMER = 1;
const REVIEWER = 9;

/** Holds as their own module will offer them; it can fail after the money was recorded. */
class FakeHoldRefunds implements IRefundSource {
  readonly purpose = 'hold_refund';
  readonly paid: (IPaidRefund & { readonly entityId: number })[] = [];
  failure: Error | null = null;

  liability: IRefundLiability = { customerUserId: CUSTOMER, owedVnd: 200_000, hasDeduction: false, refusal: null };

  lock = () => Promise.resolve(this.liability);
  listRefundable = () => Promise.resolve([]);

  recordRefund(entityId: number, refund: IPaidRefund): Promise<void> {
    if (this.failure) return Promise.reject(this.failure);
    this.paid.push({ entityId, ...refund });
    return Promise.resolve();
  }
}

let bed: Awaited<ReturnType<typeof createPaymentsTestbed>>;
let commandBus: CommandBus;
const holds = new FakeHoldRefunds();
beforeAll(async () => {
  vi.stubEnv('BANK_EVENT_SIGNING_SECRET', BANK_SIGNING_SECRET);
  bed = await createPaymentsTestbed();
  bed.app.get(RefundsFacade).registerSource(holds);
  commandBus = bed.app.get(CommandBus);
});
afterAll(() => bed.app.close());
beforeEach(async () => {
  await bed.sequelize.query('TRUNCATE outbox.messages');
  holds.failure = null;
});

let sequence = Date.now();
const newReference = () => `BANK-${sequence++}`;
const select = (sql: string, replacements: object = {}) =>
  bed.sequelize.query<Record<string, unknown>>(sql, { replacements: { ...replacements }, type: QueryTypes.SELECT });

interface INewRefund {
  readonly purpose?: RefundPurpose | 'forgotten_refund';
  readonly status?: RefundStatus;
  /** `null`: approved by the policy, without a reviewer. */
  readonly approvedBy?: number | null;
}
/** A refund of 200,000 VND as today's shop stores it. */
const addRefund = async (
  entityId: number,
  { purpose = 'purchase_refund', status = 'approved', approvedBy = REVIEWER }: INewRefund = {},
): Promise<number> => {
  const details = {
    reason: 'Cancelled',
    accountHash: 'hash',
    account: { bank: '970422', number: '123456', holder: 'NGUYEN VAN A' },
    payout: { referenceId: 'refund-1', state: 'PROCESSING' },
    history: [{ action: 'requested', by: CUSTOMER, at: '2026-12-22T00:00:00.000Z' }],
  };
  const [row] = await select(
    `INSERT INTO refunds.money_operation (purpose, entity_id, amount_vnd, requested_by_user_id, approved_by_user_id,
        request_key, request_digest, status, details, created_at, updated_at)
      VALUES (:purpose, :entityId, 200000, ${CUSTOMER}, :approvedBy, :key, 'digest', :status, :details, now(), now())
      RETURNING id`,
    { purpose, entityId, approvedBy, status, key: newReference(), details: JSON.stringify(details) },
  );
  return row!.id as number;
};
const addCancelledOrder = () => bed.orders.add({ prepaidVnd: 200_000, isOpen: false, isCancelled: true });
const payout = (externalReference: string, other: Partial<IBankPayout> = {}): IBankPayout => ({
  isSucceeded: true,
  amountVnd: 200_000,
  accountHash: 'hash',
  externalReference,
  eventId: `event-${externalReference}`,
  ...other,
});
const confirm = (refundId: number, reported: IBankPayout) =>
  commandBus.execute(new ConfirmRefundCommand(refundId, reported, 'bank_signature'));
const stored = async (id: number) =>
  (await select('SELECT * FROM refunds.money_operation WHERE id = :id', { id }))[0] as Record<string, unknown> & {
    details: { payout: object; history: { action: string }[] };
  };
const refundsOf = (orderId: number) =>
  select(
    `SELECT amount_vnd, external_reference, actor_user_id, reason FROM payments.order_prepayment
      WHERE order_id = :orderId AND kind = 'refund'`,
    { orderId },
  );
const reused = { code: 'conflict', reason: 'PAYMENT_REFERENCE_REUSED' };

describe('a refund the bank confirmed', () => {
  it('is completed once, with one ledger entry and one event, also when it is reported again', async () => {
    const orderId = await addCancelledOrder();
    const refundId = await addRefund(orderId);
    const reference = newReference();
    expect(await confirm(refundId, payout(reference))).toBe(true);
    expect(await confirm(refundId, payout(reference))).toBe(false);

    expect(await refundsOf(orderId)).toEqual([
      { amount_vnd: 200_000, external_reference: reference, actor_user_id: REVIEWER, reason: 'Cancelled' },
    ]);
    const refund = await stored(refundId);
    expect(refund).toMatchObject({ status: 'completed', version: 1, provider_reference: reference });
    expect(refund.completed_at).toBeInstanceOf(Date);
    expect(refund.details.history.map(({ action }) => action)).toEqual(['requested', 'provider_confirmed']);
    expect(refund.details.payout).toEqual({ referenceId: 'refund-1', state: 'PROCESSING' });
    expect(await bed.publishedEvents()).toEqual([
      {
        type: 'refunds.RefundCompleted.v1',
        refundId,
        purpose: 'purchase_refund',
        entityId: orderId,
        amountVnd: 200_000,
        externalReference: reference,
        verifiedBy: 'bank_signature',
      },
    ]);
  });

  it('is recorded once when two reports arrive together', async () => {
    const orderId = await addCancelledOrder();
    const refundId = await addRefund(orderId);
    const reported = payout(newReference());
    const answers = await Promise.all([confirm(refundId, reported), confirm(refundId, reported)]);
    expect(answers.toSorted()).toEqual([false, true]);
    expect(await refundsOf(orderId)).toHaveLength(1);
    expect(await bed.publishedEvents()).toHaveLength(1);
  });

  it('names the customer who asked when the policy approved it', async () => {
    const orderId = await addCancelledOrder();
    await confirm(await addRefund(orderId, { approvedBy: null }), payout(newReference()));
    expect(await refundsOf(orderId)).toMatchObject([{ actor_user_id: CUSTOMER }]);
  });

  it('goes into the ledger of the module that owes the money', async () => {
    const reference = newReference();
    const refundId = await addRefund(77, { purpose: 'hold_refund' });
    await confirm(refundId, payout(reference));
    expect(holds.paid).toEqual([
      {
        entityId: 77,
        refundId,
        amountVnd: 200_000,
        externalReference: reference,
        actorUserId: REVIEWER,
        reason: 'Cancelled',
        verifiedBy: 'bank_signature',
      },
    ]);
  });

  it('leaves nothing behind when that module fails, and can be reported again', async () => {
    const refundId = await addRefund(78, { purpose: 'hold_refund' });
    const reported = payout(newReference());
    holds.failure = new Error('database lost');
    await expect(confirm(refundId, reported)).rejects.toThrow('database lost');
    expect(await stored(refundId)).toMatchObject({ status: 'approved', provider_reference: null });
    expect(await bed.publishedEvents()).toEqual([]);
    holds.failure = null;
    expect(await confirm(refundId, reported)).toBe(true);
  });

  it('waits when no module offers its purpose', async () => {
    const refundId = await addRefund(1, { purpose: 'forgotten_refund' });
    await expect(confirm(refundId, payout(newReference()))).rejects.toMatchObject({ code: 'unavailable' });
    expect(await stored(refundId)).toMatchObject({ status: 'approved' });
  });
});

describe('a confirmation is refused', () => {
  it.each<[string, INewRefund, Partial<IBankPayout>]>([
    ['nobody approved the refund', { status: 'requested', approvedBy: null }, {}],
    ['the refund was rejected', { status: 'rejected' }, {}],
    ['the amount differs', {}, { amountVnd: 199_999 }],
    ['the account differs', {}, { accountHash: 'other' }],
    ['the payout did not succeed', {}, { isSucceeded: false }],
  ])('when %s', async (_, refund, reported) => {
    const orderId = await addCancelledOrder();
    const refundId = await addRefund(orderId, refund);
    const before = await stored(refundId);
    await expect(confirm(refundId, payout(newReference(), reported))).rejects.toMatchObject({ code: 'conflict' });
    expect(await stored(refundId)).toEqual(before);
    expect(await refundsOf(orderId)).toEqual([]);
  });

  it('when the refund does not exist', async () => {
    await expect(confirm(2_000_000_000, payout(newReference()))).rejects.toMatchObject({ code: 'not_found' });
  });

  it('when its transfer or its event completed another refund', async () => {
    const first = payout(newReference());
    await confirm(await addRefund(79, { purpose: 'hold_refund' }), first);
    const second = await addRefund(80, { purpose: 'hold_refund' });
    await expect(confirm(second, { ...first, eventId: 'another' })).rejects.toMatchObject(reused);
    await expect(confirm(second, payout(newReference(), { eventId: first.eventId }))).rejects.toMatchObject(reused);
  });

  it('when a customer paid with that transfer, however payOS wrote it', async () => {
    const reference = newReference();
    const paidOrder = await bed.orders.add();
    const money = { amountVnd: 200_000, externalReference: reference, reason: 'Bank statement' };
    await commandBus.execute(new RecordVerifiedTransferCommand(paidOrder, REVIEWER, 'receipt', money));
    const refundId = await addRefund(await addCancelledOrder());
    await expect(confirm(refundId, payout(reference))).rejects.toMatchObject(reused);
    await expect(confirm(refundId, payout(`PAYOS-${reference}`))).rejects.toMatchObject(reused);
  });
});

describe('the ledgers of the shop', () => {
  it('refuse money coming in with a reference another module recorded', async () => {
    const reference = newReference();
    const returned = await bed.orders.add();
    await bed.sequelize.query(
      `INSERT INTO payments.order_refund (order_id, actor_user_id, external_reference, merchandise_vnd, reason, created_at)
       VALUES (:returned, ${REVIEWER}, :reference, 50000, 'Return', now())`,
      { replacements: { returned, reference: reference.toLowerCase() } },
    );
    const money = { amountVnd: 200_000, externalReference: reference, reason: 'Bank statement' };
    const record = commandBus.execute(
      new RecordVerifiedTransferCommand(await bed.orders.add(), REVIEWER, 'receipt', money),
    );
    await expect(record).rejects.toMatchObject(reused);
  });

  it('are all part of the view that finds a reference', async () => {
    const [{ missing } = {}] = await select(`
      SELECT array_agg(c.table_schema || '.' || c.table_name) AS missing
        FROM information_schema.columns c
        JOIN information_schema.tables t USING (table_schema, table_name)
       WHERE c.column_name = 'external_reference' AND t.table_type = 'BASE TABLE'
         -- A link repeats the reference of the money in its order's ledger.
         AND (c.table_schema, c.table_name) <> ('payments', 'payment_link')
         AND NOT EXISTS (SELECT 1 FROM information_schema.view_table_usage u
           WHERE u.view_schema = 'payments' AND u.view_name = 'recorded_transfer'
             AND u.table_schema = c.table_schema AND u.table_name = c.table_name)`);
    expect(missing).toBeNull();
  });
});

describe('POST /api/payments/bank/confirmation', () => {
  const send = ({ body, signature }: { readonly body: object; readonly signature: string }) =>
    request(bed.app.getHttpServer())
      .post('/api/payments/bank/confirmation')
      .set('x-bank-signature', signature)
      .send(body);

  it('records a signed report once', async () => {
    const orderId = await addCancelledOrder();
    const reference = newReference();
    const report = signedConfirmation({ operationId: await addRefund(orderId), reference, nonce: reference });
    await send(report).expect(200, { recorded: true });
    await send(report).expect(200, { recorded: true, replay: true });
    expect(await refundsOf(orderId)).toHaveLength(1);
  });

  it('refuses a bad signature before it looks at the refund', async () => {
    const orderId = await addCancelledOrder();
    const { body } = signedConfirmation({ operationId: await addRefund(orderId) });
    const refused = await send({ body, signature: '0'.repeat(64) });
    expect(refused.status).toBe(401);
    expect(refused.body).toEqual({ error: 'Invalid bank signature or timestamp.', code: 'unauthorized' });
    expect(await refundsOf(orderId)).toEqual([]);
  });

  it('answers 400 for signed nonsense and 404 for an unknown refund', async () => {
    await send(signedConfirmation({ reference: 'short' })).expect(400);
    await send(signedConfirmation({ operationId: 2_000_000_000 })).expect(404);
  });
});
