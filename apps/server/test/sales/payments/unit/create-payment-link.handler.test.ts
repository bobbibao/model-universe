import { beforeEach, describe, expect, it } from 'vitest';
import { FakePaymentGateway } from '#test/fakes/fake-payment-gateway.js';
import { FakeUnitOfWork } from '#test/fakes/fake-unit-of-work.js';
import { InMemoryPaymentLinkRepository } from '#test/fakes/in-memory-payment-link.repository.js';
import { CreatePaymentLinkCommand } from '#modules/sales/payments/application/commands/create-payment-link/create-payment-link.command.js';
import { CreatePaymentLinkHandler } from '#modules/sales/payments/application/commands/create-payment-link/create-payment-link.handler.js';
import { PayableRegistry } from '#modules/sales/payments/application/services/payable.registry.js';
import { PaymentLinkUpdater } from '#modules/sales/payments/application/services/payment-link.updater.js';
import type { IPayableSnapshot } from '#modules/sales/payments/domain/payable-snapshot.interface.js';
import type { IPayableRef } from '#modules/sales/payments/domain/payable.js';

const MINUTE_MS = 60_000;
const order = { type: 'order', id: 7 } as const satisfies IPayableRef;
let snapshot: IPayableSnapshot;
let gateway: FakePaymentGateway;
let links: InMemoryPaymentLinkRepository;
let unitOfWork: FakeUnitOfWork;
let handler: CreatePaymentLinkHandler;

beforeEach(() => {
  snapshot = {
    ownerUserId: 1,
    totalVnd: 1_000_000,
    prepaidVnd: 0,
    upfrontDueVnd: 200_000,
    isOpen: true,
    isCancelled: false,
    cancellationFeeVnd: 0,
    hasWaybill: false,
    awaitsCollection: false,
    paymentDueAt: new Date(Date.now() + 24 * 60 * MINUTE_MS),
    buyer: { name: 'Nguyễn Văn A', phone: '0900000000', email: 'a@example.com' },
  };
  gateway = new FakePaymentGateway();
  links = new InMemoryPaymentLinkRepository();
  unitOfWork = new FakeUnitOfWork();
  const payables = new PayableRegistry();
  payables.register({
    type: 'order',
    find: (id) => Promise.resolve(id === order.id ? snapshot : null),
    listRefundable: () => Promise.resolve([]),
    applyReceipt: () => Promise.reject(new Error('Opening a QR moves no money.')),
  });
  handler = new CreatePaymentLinkHandler(
    unitOfWork,
    links,
    gateway,
    { linkMinutes: 30, shopPublicUrl: 'https://shop.test' },
    payables,
    new PaymentLinkUpdater(unitOfWork, links),
  );
});

const create = ({ payable = order, userId = 1 }: { payable?: IPayableRef; userId?: number } = {}) =>
  handler.execute(new CreatePaymentLinkCommand(payable, userId, 'vi'));

describe('opening a QR', () => {
  it('asks payOS for the upfront amount and shows the QR', async () => {
    const view = await create();
    const [request] = gateway.created;
    expect(request).toMatchObject({
      amountVnd: 200_000,
      description: 'MU7',
      itemName: 'Đơn hàng MU7',
      returnUrl: 'https://shop.test/vi/thank-you?orderId=7&payment=return',
      cancelUrl: 'https://shop.test/vi/thank-you?orderId=7&payment=cancel',
      buyer: snapshot.buyer,
    });
    expect(request!.expiresAt.getTime() - Date.now()).toBeGreaterThan(29 * MINUTE_MS);
    expect(request!.expiresAt.getTime() - Date.now()).toBeLessThanOrEqual(30 * MINUTE_MS);
    expect(view).toMatchObject({
      checkoutUrl: `https://pay.payos.vn/web/${request!.providerOrderCode}`,
      amountVnd: 200_000,
      accountNumber: 'VQRFIXTURE1',
      description: 'MU7',
    });
  });

  it('never keeps a QR open after the payment deadline', async () => {
    snapshot = { ...snapshot, paymentDueAt: new Date(Date.now() + 10 * MINUTE_MS) };
    expect((await create()).expiresAt).toEqual(snapshot.paymentDueAt);
  });

  it('calls payOS outside any transaction', async () => {
    gateway.duringCreate = () => {
      expect(unitOfWork.openTransactions).toBe(0);
      return Promise.resolve();
    };
    await create();
    expect(gateway.created).toHaveLength(1);
  });

  it('shows the open QR of the same amount again', async () => {
    const first = await create();
    expect((await create()).checkoutUrl).toBe(first.checkoutUrl);
    snapshot = { ...snapshot, upfrontDueVnd: 1_000_000 };
    expect((await create()).checkoutUrl).not.toBe(first.checkoutUrl);
    expect(gateway.created).toHaveLength(2);
  });

  it('replaces a QR with less than two minutes left', async () => {
    snapshot = { ...snapshot, paymentDueAt: new Date(Date.now() + 1.5 * MINUTE_MS) };
    await create();
    await create();
    expect(gateway.created).toHaveLength(2);
  });

  it('stops after 50 attempts for one order', async () => {
    gateway.duringCreate = () => Promise.reject(new Error('down'));
    for (let attempt = 0; attempt < 50; attempt++) await expect(create()).rejects.toThrow('down');
    await expect(create()).rejects.toMatchObject({ code: 'conflict' });
    expect(gateway.created).toHaveLength(50);
  });
});

describe('payOS answers with a problem', () => {
  it('uses another order code when payOS knows the first one', async () => {
    gateway.duplicateCodesLeft = 2;
    await create();
    const codes = gateway.created.map(({ providerOrderCode }) => providerOrderCode);
    expect(codes).toHaveLength(3);
    expect(links.all.map(({ props }) => props.providerOrderCode)).toEqual([codes[2]]);
  });

  it('gives up after three order codes', async () => {
    gateway.duplicateCodesLeft = 3;
    await expect(create()).rejects.toMatchObject({ code: 'unavailable', reason: 'PAYMENT_UNAVAILABLE' });
    expect(gateway.created).toHaveLength(3);
    expect(links.all[0]!.props.status).toBe('FAILED');
  });

  it('closes the QR when the order was cancelled meanwhile', async () => {
    gateway.duringCreate = async () => {
      const [link] = links.all;
      link!.close('CANCELLED');
      await links.save(link!);
    };
    await expect(create()).rejects.toMatchObject({ code: 'conflict' });
    expect(gateway.cancelled).toEqual([gateway.created[0]!.providerOrderCode]);
    expect(links.all[0]!.props.status).toBe('CANCELLED');
  });
});

describe('refusals', () => {
  it.each<[string, Partial<IPayableSnapshot>, object]>([
    ['nothing to pay online', { isOpen: false }, { code: 'conflict' }],
    ['the upfront amount is there', { prepaidVnd: 200_000 }, { code: 'conflict', reason: 'ALREADY_PAID' }],
    ['the deadline passed', { paymentDueAt: new Date(0) }, { code: 'conflict', reason: 'PAYMENT_EXPIRED' }],
    ["someone else's order", { ownerUserId: 2 }, { code: 'not_found' }],
    ['a sale without an account', { ownerUserId: null }, { code: 'not_found' }],
  ])('%s', async (_, facts, error) => {
    snapshot = { ...snapshot, ...facts };
    await expect(create()).rejects.toMatchObject(error);
    expect(gateway.created).toEqual([]);
    expect(links.all).toEqual([]);
  });

  it('an unknown order, and a type nobody registered', async () => {
    await expect(create({ payable: { type: 'order', id: 8 } })).rejects.toMatchObject({ code: 'not_found' });
    const session = { type: 'checkout_session', id: 7 } as const;
    await expect(create({ payable: session })).rejects.toMatchObject({ code: 'unavailable' });
  });

  it('payOS is not configured', async () => {
    gateway.isEnabled = false;
    await expect(create()).rejects.toMatchObject({ code: 'unavailable', reason: 'PAYMENT_UNAVAILABLE' });
  });
});
