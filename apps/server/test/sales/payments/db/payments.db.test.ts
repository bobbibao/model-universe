import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { QueryTypes } from 'sequelize';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { orderIdOfSession } from '#test/fakes/fake-payable-source.js';
import { providerTransaction } from '#test/fakes/fake-payment-gateway.js';
import { createPaymentsTestbed } from '#test/fakes/payments-testbed.js';
import { ConflictError, UnavailableError } from '#common/domain/errors.js';
import { CancelPaymentLinksCommand } from '#modules/sales/payments/application/commands/cancel-payment-links/cancel-payment-links.command.js';
import { CreatePaymentLinkCommand } from '#modules/sales/payments/application/commands/create-payment-link/create-payment-link.command.js';
import { ReconcileAllOpenLinksCommand } from '#modules/sales/payments/application/commands/reconcile-all-open-links/reconcile-all-open-links.command.js';
import { ReconcilePayableCommand } from '#modules/sales/payments/application/commands/reconcile-payable/reconcile-payable.command.js';
import { RecordCollectionCommand } from '#modules/sales/payments/application/commands/record-collection/record-collection.command.js';
import { RecordProviderPaymentCommand } from '#modules/sales/payments/application/commands/record-provider-payment/record-provider-payment.command.js';
import { RecordVerifiedTransferCommand } from '#modules/sales/payments/application/commands/record-verified-transfer/record-verified-transfer.command.js';
import { CancelPaymentLinksOnOrderCancelledHandler } from '#modules/sales/payments/application/event-handlers/cancel-payment-links-on-order-cancelled.handler.js';
import { GetPaymentStatusQuery } from '#modules/sales/payments/application/queries/get-payment-status/get-payment-status.query.js';
import type { IPayableRef } from '#modules/sales/payments/domain/payable.js';
import type { PrepaymentKind } from '#modules/sales/payments/domain/receipt.policy.js';

const ADMIN = 9;
let bed: Awaited<ReturnType<typeof createPaymentsTestbed>>;
let commandBus: CommandBus;
beforeAll(async () => {
  bed = await createPaymentsTestbed();
  commandBus = bed.app.get(CommandBus);
});
afterAll(() => bed.app.close());
beforeEach(async () => {
  await bed.sequelize.query('TRUNCATE outbox.messages');
  bed.gateway.duringCancel = () => Promise.resolve();
  bed.orders.failure = null;
  bed.sessions.failure = null;
});

let sequence = Date.now();
const newReference = () => `FT${sequence++}`;
const orderRef = (id: number): IPayableRef => ({ type: 'order', id });

/** Opens a QR and answers with its provider order code. */
const openLink = async (payable: IPayableRef): Promise<number> => {
  await commandBus.execute(new CreatePaymentLinkCommand(payable, 1, 'vi'));
  return bed.gateway.created.at(-1)!.providerOrderCode;
};
const webhook = (providerOrderCode: number, amountVnd: number, reference: string) =>
  commandBus.execute(
    new RecordProviderPaymentCommand({
      providerOrderCode,
      amountVnd,
      transactions: [providerTransaction(reference, amountVnd)],
      verifiedBy: 'payos_webhook',
    }),
  );
const staffTransfer = (orderId: number, kind: PrepaymentKind, amountVnd: number, externalReference: string) =>
  commandBus.execute(
    new RecordVerifiedTransferCommand(orderId, ADMIN, kind, { amountVnd, externalReference, reason: 'Bank statement' }),
  );
const collect = (orderId: number, amountVnd: number, externalReference: string) =>
  commandBus.execute(
    new RecordCollectionCommand(orderId, ADMIN, { amountVnd, externalReference, reason: 'GHN remittance' }),
  );
const select = (sql: string, id: number) =>
  bed.sequelize.query<Record<string, unknown>>(sql, { replacements: { id }, type: QueryTypes.SELECT });
const ledger = (orderId: number) =>
  select(
    'SELECT kind, amount_vnd, external_reference FROM payments.order_prepayment WHERE order_id = :id ORDER BY id',
    orderId,
  );
const linkStatus = async (code: number) =>
  (await select('SELECT status FROM payments.payment_link WHERE provider_order_code = :id', code))[0]?.status;
const sources = (code: number) =>
  select(
    `SELECT reference, account_number, verified_by FROM payments.payment_source
      WHERE link_id = (SELECT id FROM payments.payment_link WHERE provider_order_code = :id) ORDER BY id`,
    code,
  );
const prepaidVnd = async (orderId: number) => (await bed.orders.find(orderId))?.prepaidVnd;
const PROBLEM = 'payments.PaymentProblemDetected.v1';
const CONFIRMED = 'payments.PaymentConfirmed.v1';

describe('a payment payOS confirms', () => {
  it('is recorded with its paying account and event', async () => {
    const id = await bed.orders.add();
    const code = await openLink(orderRef(id));
    const reference = newReference();

    expect(await webhook(code, 200_000, reference)).toBe(true);

    expect(await prepaidVnd(id)).toBe(200_000);
    expect(await linkStatus(code)).toBe('PAID');
    expect(await ledger(id)).toEqual([
      { kind: 'receipt', amount_vnd: 200_000, external_reference: `PAYOS-${reference}` },
    ]);
    expect(await sources(code)).toEqual([{ reference, account_number: '0123456789', verified_by: 'payos_webhook' }]);
    expect(await bed.publishedEvents()).toEqual([
      {
        type: CONFIRMED,
        orderId: id,
        kind: 'receipt',
        amountVnd: 200_000,
        receivedVnd: 200_000,
        isSettled: false,
        externalReference: `PAYOS-${reference}`,
        verifiedBy: 'payos',
        isAtPlacement: false,
      },
    ]);
  });

  it('is ignored when no link of this shop has the code', async () => {
    expect(await webhook(123, 3000, newReference())).toBe(false);
    expect(await bed.publishedEvents()).toEqual([]);
  });

  it('counts once, however often and however close together payOS repeats it', async () => {
    const id = await bed.orders.add();
    const code = await openLink(orderRef(id));
    const reference = newReference();
    const answers = await Promise.all(Array.from({ length: 8 }, () => webhook(code, 200_000, reference)));
    expect(answers).toEqual(Array(8).fill(true));
    expect(await prepaidVnd(id)).toBe(200_000);
    expect(await ledger(id)).toHaveLength(1);
    expect(await bed.publishedEvents()).toHaveLength(1);
  });

  it('belongs to the order a checkout session becomes', async () => {
    const id = await bed.sessions.add({ upfrontDueVnd: 1_000_000 });
    const code = await openLink({ type: 'checkout_session', id });
    await webhook(code, 1_000_000, newReference());
    expect(await ledger(orderIdOfSession(id))).toHaveLength(1);
    expect(await select('SELECT order_id FROM payments.payment_link WHERE provider_order_code = :id', code)).toEqual([
      { order_id: orderIdOfSession(id) },
    ]);
    expect(await bed.publishedEvents()).toMatchObject([
      { type: CONFIRMED, orderId: orderIdOfSession(id), isSettled: true },
    ]);
  });

  it('for a session that is already an order is reported, not lost', async () => {
    const id = await bed.sessions.add();
    const first = await openLink({ type: 'checkout_session', id });
    await bed.sequelize.query(
      'UPDATE payments.payment_link SET expires_at = now() WHERE provider_order_code = :first',
      {
        replacements: { first },
      },
    );
    const second = await openLink({ type: 'checkout_session', id });
    await webhook(first, 200_000, newReference());
    await webhook(second, 200_000, newReference());
    expect(await ledger(orderIdOfSession(id))).toHaveLength(1);
    expect(await bed.publishedEvents()).toMatchObject([
      { type: CONFIRMED },
      { type: PROBLEM, payable: { type: 'checkout_session', id }, problem: 'not_applicable', unappliedVnd: 200_000 },
    ]);
  });
});

describe('two different payments at once', () => {
  const openTwoLinks = async (id: number) => {
    const first = await openLink(orderRef(id));
    await bed.sequelize.query(
      'UPDATE payments.payment_link SET expires_at = now() WHERE provider_order_code = :first',
      {
        replacements: { first },
      },
    );
    return [first, await openLink(orderRef(id))] as const;
  };

  it('both count while the order can take them', async () => {
    const id = await bed.orders.add();
    const [first, second] = await openTwoLinks(id);
    await Promise.all([webhook(first, 200_000, newReference()), webhook(second, 200_000, newReference())]);
    expect(await prepaidVnd(id)).toBe(400_000);
    expect((await ledger(id)).map(({ kind }) => kind)).toEqual(['receipt', 'topup']);
  });

  it('never take the order above its total', async () => {
    const id = await bed.orders.add({ upfrontDueVnd: 1_000_000 });
    const [first, second] = await openTwoLinks(id);
    await Promise.all([webhook(first, 1_000_000, newReference()), webhook(second, 1_000_000, newReference())]);
    expect(await prepaidVnd(id)).toBe(1_000_000);
    expect(await ledger(id)).toHaveLength(1);
    expect(await bed.publishedEvents()).toMatchObject([
      { type: CONFIRMED, isSettled: true },
      { type: PROBLEM, problem: 'not_applicable', unappliedVnd: 1_000_000 },
    ]);
  });

  it('into the same QR: the second one is reported', async () => {
    const id = await bed.orders.add();
    const code = await openLink(orderRef(id));
    await webhook(code, 200_000, newReference());
    const reference = newReference();
    await webhook(code, 200_000, reference);
    await webhook(code, 200_000, reference);
    expect(await prepaidVnd(id)).toBe(200_000);
    expect(await bed.publishedEvents()).toMatchObject([
      { type: CONFIRMED },
      { type: PROBLEM, reason: 'ALREADY_PAID', unappliedVnd: 200_000, externalReference: `PAYOS-${reference}` },
    ]);
  });
});

describe('too little, too much, too late', () => {
  it('too little is reported once and completed by the next status check', async () => {
    const id = await bed.orders.add();
    const code = await openLink(orderRef(id));
    const [first, second] = [newReference(), newReference()];
    await webhook(code, 150_000, first);
    await webhook(code, 150_000, first);
    expect(await linkStatus(code)).toBe('UNDERPAID');
    expect(await prepaidVnd(id)).toBe(0);
    expect(await bed.publishedEvents()).toMatchObject([
      { type: PROBLEM, problem: 'underpaid', transferredVnd: 150_000, expectedVnd: 200_000, unappliedVnd: 150_000 },
    ]);

    bed.gateway.remote.set(code, {
      status: 'PAID',
      amountVnd: 200_000,
      transactions: [providerTransaction(first, 150_000), providerTransaction(second, 50_000)],
    });
    await commandBus.execute(new ReconcilePayableCommand(orderRef(id), 1));
    expect(await prepaidVnd(id)).toBe(200_000);
    expect(await sources(code)).toHaveLength(2);
    // The late webhook of the second part is already known.
    await webhook(code, 50_000, second);
    expect(await bed.publishedEvents()).toHaveLength(2);
  });

  it('too much: the order takes its total and the rest is reported', async () => {
    const id = await bed.orders.add();
    await webhook(await openLink(orderRef(id)), 1_300_000, newReference());
    expect(await prepaidVnd(id)).toBe(1_000_000);
    expect(await bed.publishedEvents()).toMatchObject([
      { type: CONFIRMED, amountVnd: 1_000_000, isSettled: true },
      { type: PROBLEM, problem: 'overpaid', transferredVnd: 1_300_000, unappliedVnd: 300_000 },
    ]);
  });

  it('for a cancelled order: kept as paid, reported, and not in the ledger', async () => {
    const id = await bed.orders.add();
    const code = await openLink(orderRef(id));
    await bed.orders.change(id, { isOpen: false });
    await commandBus.execute(new CancelPaymentLinksCommand(orderRef(id), 'Customer changed their mind'));
    expect(await linkStatus(code)).toBe('CANCELLED');
    expect(bed.gateway.cancelled).toContain(code);

    await webhook(code, 200_000, newReference());
    expect(await linkStatus(code)).toBe('PAID');
    expect(await ledger(id)).toEqual([]);
    expect(await bed.publishedEvents()).toMatchObject([
      { type: PROBLEM, problem: 'not_applicable', unappliedVnd: 200_000 },
    ]);
  });
});

describe('a checkout session', () => {
  const session = (id: number): IPayableRef => ({ type: 'checkout_session', id });

  it('takes the amount of the QR the customer paid, also after they chose another plan', async () => {
    const id = await bed.sessions.add({ upfrontDueVnd: 200_000 });
    const code = await openLink(session(id));
    await bed.sessions.change(id, { upfrontDueVnd: 1_000_000 });
    await webhook(code, 200_000, newReference());
    expect(bed.sessions.received.at(-1)).toMatchObject({ amountVnd: 200_000, agreedUpfrontVnd: 200_000 });
    expect(await bed.publishedEvents()).toMatchObject([
      { type: CONFIRMED, orderId: orderIdOfSession(id), amountVnd: 200_000 },
    ]);
  });

  it('while an order keeps to what is due now', async () => {
    const id = await bed.orders.add({ upfrontDueVnd: 200_000 });
    const code = await openLink(orderRef(id));
    await bed.orders.change(id, { upfrontDueVnd: 1_000_000 });
    await webhook(code, 200_000, newReference());
    expect(await ledger(id)).toEqual([]);
    expect(await bed.publishedEvents()).toMatchObject([
      { type: PROBLEM, reason: 'PREPAYMENT_AMOUNT', unappliedVnd: 200_000 },
    ]);
  });

  it('is paid once: a second QR is money to give back, also when the session still looks open', async () => {
    const id = await bed.sessions.add();
    const first = await openLink(session(id));
    await bed.sessions.change(id, { upfrontDueVnd: 300_000 });
    const second = await openLink(session(id));
    await webhook(first, 200_000, newReference());
    await bed.sessions.change(id, { isOpen: true });
    await webhook(second, 300_000, newReference());
    expect(await linkStatus(second)).toBe('PAID');
    expect(await ledger(orderIdOfSession(id))).toHaveLength(1);
    expect(await bed.publishedEvents()).toMatchObject([
      { type: CONFIRMED, amountVnd: 200_000 },
      { type: PROBLEM, problem: 'not_applicable', transferredVnd: 300_000, unappliedVnd: 300_000 },
    ]);
  });

  it('whose order cannot be created: the payment is kept and reported once', async () => {
    const id = await bed.sessions.add();
    const code = await openLink(session(id));
    const reference = newReference();
    bed.sessions.failure = new ConflictError('The model is sold out.', { reason: 'OUT_OF_STOCK' });

    expect(await webhook(code, 200_000, reference)).toBe(true);
    expect(await webhook(code, 200_000, reference)).toBe(true);

    expect(await bed.sessions.find(id)).toMatchObject({ prepaidVnd: 0, isOpen: true });
    expect(await ledger(orderIdOfSession(id))).toEqual([]);
    expect(await sources(code)).toHaveLength(1);
    const [link] = await select(
      'SELECT status, external_reference, order_id FROM payments.payment_link WHERE provider_order_code = :id',
      code,
    );
    expect(link).toEqual({ status: 'PAID', external_reference: `PAYOS-${reference}`, order_id: null });
    expect(await bed.publishedEvents()).toEqual([
      {
        type: PROBLEM,
        payable: session(id),
        problem: 'not_applicable',
        transferredVnd: 200_000,
        expectedVnd: 200_000,
        unappliedVnd: 200_000,
        externalReference: `PAYOS-${reference}`,
        reason: 'OUT_OF_STOCK',
      },
    ]);
  });
});

describe('a failure in the middle', () => {
  it.each([
    new Error('connection lost'),
    new UnavailableError('connection lost'),
    new ConflictError('connection lost', { isRetryable: true }),
  ])('leaves nothing behind, and the next webhook records the payment (%s)', async (failure) => {
    const id = await bed.orders.add();
    const code = await openLink(orderRef(id));
    const reference = newReference();
    bed.orders.failure = failure;
    await expect(webhook(code, 200_000, reference)).rejects.toThrow('connection lost');
    expect(await prepaidVnd(id)).toBe(0);
    expect(await linkStatus(code)).toBe('PENDING');
    expect(await ledger(id)).toEqual([]);
    expect(await sources(code)).toEqual([]);
    expect(await bed.publishedEvents()).toEqual([]);

    bed.orders.failure = null;
    await webhook(code, 200_000, reference);
    expect(await prepaidVnd(id)).toBe(200_000);
    expect(await bed.publishedEvents()).toHaveLength(1);
  });
});

describe('transfers staff verify', () => {
  it('records the receipt, then a top-up up to the total', async () => {
    const id = await bed.orders.add();
    await staffTransfer(id, 'receipt', 200_000, newReference());
    await staffTransfer(id, 'topup', 800_000, newReference());
    expect(await prepaidVnd(id)).toBe(1_000_000);
    expect(await bed.publishedEvents()).toMatchObject([
      { type: CONFIRMED, kind: 'receipt', verifiedBy: 'staff', isSettled: false },
      { type: CONFIRMED, kind: 'topup', receivedVnd: 1_000_000, isSettled: true },
    ]);
  });

  it('is safe to repeat, also at the same time; the same reference for something else is refused', async () => {
    const id = await bed.orders.add();
    const other = await bed.orders.add();
    const reference = newReference();
    await Promise.all(Array.from({ length: 4 }, () => staffTransfer(id, 'receipt', 200_000, reference)));
    expect(await ledger(id)).toHaveLength(1);
    expect(await bed.publishedEvents()).toHaveLength(1);

    const reused = { code: 'conflict', reason: 'PAYMENT_REFERENCE_REUSED' };
    await expect(staffTransfer(id, 'receipt', 300_000, reference)).rejects.toMatchObject(reused);
    await expect(staffTransfer(id, 'topup', 200_000, reference)).rejects.toMatchObject(reused);
    await expect(staffTransfer(other, 'receipt', 200_000, reference)).rejects.toMatchObject(reused);
    await expect(staffTransfer(other, 'receipt', 200_000, `PAYOS-${reference}`)).rejects.toMatchObject(reused);
    expect(await prepaidVnd(other)).toBe(0);
  });

  it('refuses a transfer the order cannot take, and an unknown order', async () => {
    const id = await bed.orders.add();
    await expect(staffTransfer(id, 'receipt', 199_999, newReference())).rejects.toMatchObject({
      reason: 'PREPAYMENT_AMOUNT',
    });
    await expect(staffTransfer(2_000_000_000, 'receipt', 200_000, newReference())).rejects.toMatchObject({
      code: 'not_found',
    });
    expect(await ledger(id)).toEqual([]);
  });

  it('count once with the webhook of the same transfer, whoever comes first', async () => {
    for (let round = 0; round < 10; round++) {
      const id = await bed.orders.add();
      const code = await openLink(orderRef(id));
      const reference = newReference();
      await Promise.all([webhook(code, 200_000, reference), staffTransfer(id, 'receipt', 200_000, reference)]);
      expect(await prepaidVnd(id)).toBe(200_000);
      expect(await ledger(id)).toHaveLength(1);
      expect(await linkStatus(code)).toBe('PAID');
    }
    expect(await bed.publishedEvents()).toHaveLength(10);
  });
});

describe('cash on delivery', () => {
  it('is confirmed once, for the remainder', async () => {
    const id = await bed.orders.add({ prepaidVnd: 200_000, isOpen: false, awaitsCollection: true });
    const reference = newReference();
    await expect(collect(id, 700_000, newReference())).rejects.toMatchObject({ reason: 'COLLECTION_AMOUNT' });
    await collect(id, 800_000, reference);
    await collect(id, 800_000, reference);
    await expect(collect(id, 800_000, newReference())).rejects.toMatchObject({ code: 'conflict' });
    expect(await bed.publishedEvents()).toMatchObject([
      { type: CONFIRMED, kind: 'collection', amountVnd: 800_000, receivedVnd: 1_000_000, isSettled: true },
    ]);
  });

  it('shares its bank references with the upfront transfers', async () => {
    const prepaid = await bed.orders.add();
    const delivered = await bed.orders.add({ prepaidVnd: 200_000, isOpen: false, awaitsCollection: true });
    const reused = { reason: 'PAYMENT_REFERENCE_REUSED' };
    const [first, second] = [newReference(), newReference()];
    await staffTransfer(prepaid, 'receipt', 200_000, first);
    await expect(collect(delivered, 800_000, first)).rejects.toMatchObject(reused);
    await collect(delivered, 800_000, second);
    await expect(staffTransfer(prepaid, 'topup', 800_000, second)).rejects.toMatchObject(reused);
  });
});

describe('links nobody pays any more', () => {
  it('a payment that arrives while the link is being cancelled stays', async () => {
    const id = await bed.orders.add();
    const code = await openLink(orderRef(id));
    bed.gateway.duringCancel = () => webhook(code, 200_000, newReference());
    await commandBus.execute(new CancelPaymentLinksCommand(orderRef(id), 'x'));
    expect(await linkStatus(code)).toBe('PAID');
    expect(await prepaidVnd(id)).toBe(200_000);
  });

  it('are closed after an order was cancelled, also when payOS is down', async () => {
    const id = await bed.orders.add();
    const code = await openLink(orderRef(id));
    let calls = 0;
    bed.gateway.duringCancel = () => {
      calls++;
      return Promise.reject(new Error('down'));
    };
    const handler = bed.app.get(CancelPaymentLinksOnOrderCancelledHandler);
    const event = {
      id: `event-${id}`,
      type: 'orders.OrderCancelled.v1',
      occurredAt: new Date(),
      payload: { orderId: id, reason: 'out_of_stock', cancelledBy: 'staff' as const },
    };
    await handler.handle(event);
    await handler.handle(event);
    expect(calls).toBe(1);
    expect(await linkStatus(code)).toBe('CANCELLED');
  });

  it('take the status payOS gives them', async () => {
    const id = await bed.orders.add();
    const code = await openLink(orderRef(id));
    bed.gateway.remote.set(code, { status: 'EXPIRED', amountVnd: 0, transactions: [] });
    await commandBus.execute(new ReconcilePayableCommand(orderRef(id), 1));
    expect(await linkStatus(code)).toBe('EXPIRED');
  });
});

describe('the minute job', () => {
  const age = (code: number, updated: string, expires: string) =>
    bed.sequelize.query(
      `UPDATE payments.payment_link SET updated_at = now() - interval '${updated}',
         expires_at = now() - interval '${expires}' WHERE provider_order_code = :code`,
      { replacements: { code } },
    );

  it('settles links nobody asked about, past the one payOS cannot answer', async () => {
    await bed.sequelize.query(`UPDATE payments.payment_link SET status = 'EXPIRED' WHERE status = 'PENDING'`);
    const open = async (updated: string, expires: string) => {
      const id = await bed.orders.add();
      const code = await openLink(orderRef(id));
      await age(code, updated, expires);
      return { id, code };
    };
    const silent = await open('10 minutes', '1 minute');
    const paid = await open('5 minutes', '50 minutes');
    const justChecked = await open('1 minute', '1 minute');
    const longExpired = await open('5 minutes', '61 minutes');
    for (const { code } of [paid, justChecked, longExpired])
      bed.gateway.remote.set(code, {
        status: 'PAID',
        amountVnd: 200_000,
        transactions: [providerTransaction(newReference(), 200_000)],
      });

    await commandBus.execute(new ReconcileAllOpenLinksCommand());

    expect(await prepaidVnd(paid.id)).toBe(200_000);
    expect(await linkStatus(silent.code)).toBe('PENDING');
    expect(await prepaidVnd(justChecked.id)).toBe(0);
    expect(await prepaidVnd(longExpired.id)).toBe(0);
    const [row] = await select(
      `SELECT updated_at > now() - interval '1 minute' AS checked FROM payments.payment_link
        WHERE provider_order_code = :id`,
      silent.code,
    );
    expect(row).toEqual({ checked: true });
  });
});

describe('what the customer sees', () => {
  const status = (id: number, userId?: number) =>
    bed.app.get(QueryBus).execute(new GetPaymentStatusQuery(orderRef(id), userId));

  it('the open QR until the money arrives', async () => {
    const id = await bed.orders.add();
    expect(await status(id, 1)).toMatchObject({
      ...{ onlinePayment: true, paid: false, link: null, receivingAccount: null },
    });
    const code = await openLink(orderRef(id));
    expect(await status(id, 1)).toMatchObject({
      upfrontDueVnd: 200_000,
      link: { amountVnd: 200_000, qrCode: `000201-fixture-${code}`, description: `MU${id}`.slice(0, 9) },
    });
    await webhook(code, 200_000, newReference());
    expect(await status(id, 1)).toMatchObject({ paid: true, prepaidVnd: 200_000, link: null });
  });

  it("not someone else's payment", async () => {
    const id = await bed.orders.add();
    const notFound = { code: 'not_found' };
    await expect(status(id, 2)).rejects.toMatchObject(notFound);
    await expect(commandBus.execute(new CreatePaymentLinkCommand(orderRef(id), 2, 'vi'))).rejects.toMatchObject(
      notFound,
    );
    await expect(commandBus.execute(new ReconcilePayableCommand(orderRef(id), 2))).rejects.toMatchObject(notFound);
    expect(await status(id)).toMatchObject({ paid: false });
  });
});

describe('the database', () => {
  it('takes links without a deadline or memo, and money for them still counts', async () => {
    const id = await bed.orders.add();
    const code = await openLink(orderRef(id));
    await bed.sequelize.query(
      'UPDATE payments.payment_link SET expires_at = NULL, description = NULL WHERE provider_order_code = :code',
      { replacements: { code } },
    );
    await webhook(code, 200_000, newReference());
    expect(await linkStatus(code)).toBe('PAID');
    expect(await prepaidVnd(id)).toBe(200_000);
  });

  it.each(['payment_source', 'order_prepayment', 'order_receipt'])('refuses to change or delete %s', async (table) => {
    const id = await bed.orders.add();
    await webhook(await openLink(orderRef(id)), 200_000, newReference());
    const delivered = await bed.orders.add({ isOpen: false, awaitsCollection: true });
    await collect(delivered, 1_000_000, newReference());
    await expect(bed.sequelize.query(`UPDATE payments.${table} SET amount_vnd = 1`)).rejects.toThrow('append-only');
    await expect(bed.sequelize.query(`DELETE FROM payments.${table}`)).rejects.toThrow('append-only');
  });

  it('takes one receipt and one refund per order, any number of top-ups, and each reference once', async () => {
    const add = (orderId: number, kind: string, reference: string) =>
      bed.sequelize.query(
        `INSERT INTO payments.order_prepayment (order_id, kind, amount_vnd, external_reference, reason)
         VALUES (:orderId, :kind, 1000, :reference, 'test')`,
        { replacements: { orderId, kind, reference } },
      );
    const id = await bed.orders.add();
    const other = await bed.orders.add();
    const reference = newReference();
    await add(id, 'receipt', reference);
    await add(id, 'refund', newReference());
    await add(id, 'topup', newReference());
    await add(id, 'topup', newReference());
    const duplicate = { name: 'SequelizeUniqueConstraintError' };
    await expect(add(id, 'receipt', newReference())).rejects.toMatchObject(duplicate);
    await expect(add(id, 'refund', newReference())).rejects.toMatchObject(duplicate);
    await expect(add(other, 'receipt', reference.toLowerCase())).rejects.toMatchObject(duplicate);
    await expect(add(other, 'gift', newReference())).rejects.toThrow('order_prepayment_kind_check');
  });
});
