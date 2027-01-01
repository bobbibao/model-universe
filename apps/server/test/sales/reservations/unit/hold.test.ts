import { describe, expect, it } from 'vitest';
import { depositBalanceVnd, type IHoldPayment } from '#modules/sales/reservations/domain/hold-ledger.js';
import { DAY_MS, HOLD_RULE_VERSION } from '#modules/sales/reservations/domain/hold-terms.js';
import { Hold, type IHold } from '#modules/sales/reservations/domain/hold.entity.js';

const NOW = new Date('2026-12-01T05:00:00Z');
const recipient = { recipientName: 'Lan', phone: '0912345678', address: '12 Kim Mã', ward: null, district: null };
const facts: IHold = {
  id: 7,
  customerUserId: 1,
  productId: 5,
  productName: 'RX-78-2',
  imageUrl: '/a.webp',
  quantity: 1,
  unitPriceVnd: 1_000_000,
  originalMerchandiseVnd: 1_000_000,
  discountVnd: 0,
  totalVnd: 1_000_000,
  requestKey: 'KEY-00001',
  policyVersion: 1,
  ruleVersion: HOLD_RULE_VERSION,
  acceptedTerms: null,
  benefitSnapshot: null,
  couponBudgetVnd: 0,
  isCouponReserved: false,
  snapshot: {},
  status: 'awaiting_payment',
  paidVnd: 0,
  startedAt: null,
  expiresAt: null,
  extensionDays: 0,
  isStockHeld: false,
  recipient: null,
  deliveryMethod: null,
  orderId: null,
  depositTransferredVnd: 0,
  depositTransferredAt: null,
  needsReconciliation: false,
  isDisputed: false,
  isPaymentReversed: false,
  createdAt: NOW,
};
const hold = (change: Partial<IHold> = {}) => Hold.restore({ ...facts, ...change });
const running = (change: Partial<IHold> = {}) =>
  hold({
    status: 'holding',
    paidVnd: 200_000,
    startedAt: NOW,
    expiresAt: new Date(+NOW + 10 * DAY_MS),
    isStockHeld: true,
    ...change,
  });
const after = (days: number) => new Date(+NOW + days * DAY_MS);

describe('money', () => {
  it('starts the hold with the payment that reaches a fifth, and moves the deadline only with the next step', () => {
    const started = hold();
    expect(started.startsWith(199_999)).toBe(false);
    started.receive(100_000, false, NOW);
    expect(started.props).toMatchObject({ status: 'awaiting_payment', startedAt: null, expiresAt: null });
    expect(started.startsWith(100_000)).toBe(true);
    started.receive(100_000, true, NOW);
    expect(started.props).toMatchObject({ status: 'holding', isStockHeld: true, expiresAt: after(10) });
    expect(started.startsWith(1)).toBe(false);
    started.receive(100_000, false, after(4));
    expect(started.props.expiresAt).toEqual(after(10));
    started.receive(200_000, false, after(5));
    expect(started.props).toMatchObject({ startedAt: NOW, expiresAt: after(25) });
    started.receive(500_000, false, after(6));
    expect(started.props).toMatchObject({ status: 'PAID_IN_FULL', expiresAt: null });
  });

  it.each<[string, Partial<IHold>]>([
    ['of the old shop', { ruleVersion: 'legacy' }],
    ['under dispute', { isDisputed: true }],
    ['with a payment the bank took back', { isPaymentReversed: true }],
    ['with money to compare', { needsReconciliation: true }],
    ['past its deadline', { expiresAt: NOW }],
    ['that is cancelled', { status: 'cancelled' }],
    ['that waits for its cancellation', { status: 'cancel_requested' }],
    ['that is an order', { status: 'fulfilling' }],
  ])('is not taken by a hold %s', (_name, change) => {
    const closed = running(change);
    expect(closed.canTake(1, NOW)).toBe(false);
    expect(() => {
      closed.receive(1, false, NOW);
    }).toThrow('cannot take');
  });

  it('is not taken above the price', () => {
    expect(running().canTake(800_000, NOW)).toBe(true);
    expect(running().canTake(800_001, NOW)).toBe(false);
  });

  it('keeps a delivery request while more money arrives', () => {
    const requested = running({ status: 'delivery_requested' });
    requested.receive(100_000, false, NOW);
    expect(requested.props.status).toBe('delivery_requested');
  });
});

describe('the deadline', () => {
  it('ends a hold on the very moment, but never one that is paid in full', () => {
    expect(running().isExpired(new Date(+after(10) - 1))).toBe(false);
    expect(running().isExpired(after(10))).toBe(true);
    expect(running({ paidVnd: 1_000_000 }).isExpired(after(99))).toBe(false);
  });

  it('is extended only for a running hold', () => {
    const extended = running();
    extended.extend(5, after(9));
    extended.extend(1, after(9));
    expect(extended.props).toMatchObject({ extensionDays: 6, expiresAt: after(16) });
    expect(() => {
      running().extend(5, after(10));
    }).toThrow('running');
    expect(() => {
      hold().extend(5, NOW);
    }).toThrow('not started');
    expect(() => {
      running({ status: 'PAID_IN_FULL', paidVnd: 1_000_000, expiresAt: null }).extend(5, NOW);
    }).toThrow('fully paid');
    expect(() => {
      running({ ruleVersion: 'legacy' }).extend(5, NOW);
    }).toThrow('running');
  });
});

describe('delivery', () => {
  const contact = { ...recipient, city: 'Hà Nội', note: null, meeting: null };

  it('is asked for, taken back and asked for again', () => {
    const requested = running();
    requested.requestDelivery('pickup', contact, NOW);
    expect(requested.requireDeliverable(NOW)).toEqual(contact);
    requested.withdrawDeliveryRequest(NOW);
    expect(requested.props).toMatchObject({ status: 'holding', recipient: null, deliveryMethod: null });
    expect(() => {
      requested.withdrawDeliveryRequest(NOW);
    }).toThrow('No unconfirmed');
  });

  it('is not possible without held goods, under review or after the deadline', () => {
    for (const change of [{ isStockHeld: false }, { isDisputed: true }, { expiresAt: NOW }, { status: 'cancelled' }])
      expect(() => {
        running(change as Partial<IHold>).requestDelivery('delivery', contact, NOW);
      }).toThrow();
    const request = { status: 'delivery_requested', recipient: contact } as const;
    for (const change of [{ isDisputed: true }, { expiresAt: NOW }, { depositTransferredAt: NOW }])
      expect(() => running({ ...request, ...change }).requireDeliverable(NOW)).toThrow();
  });
});

describe('the end', () => {
  it('of a hold with an order comes only from the order', () => {
    const ordered = running({ status: 'fulfilling', orderId: 3 });
    expect(() => {
      ordered.end('cancelled');
    }).toThrow('Cancel the order');
    expect(() => {
      ordered.requestCancellation();
    }).toThrow('Cancel the order');
    expect(ordered.followOrder('cancelled')).toBe(true);
    expect(ordered.followOrder('cancelled')).toBe(false);
    expect(ordered.props).toMatchObject({ status: 'cancelled', isStockHeld: false });
  });

  it('comes with money the bank took back, unless there is an order', () => {
    const reversed = running();
    reversed.reversePayment(150_000);
    expect(reversed.props).toMatchObject({ status: 'cancelled', isStockHeld: false, paidVnd: 50_000 });
    const ordered = running({ status: 'fulfilling', orderId: 3 });
    ordered.reversePayment(200_000);
    expect(ordered.props).toMatchObject({ status: 'fulfilling', isStockHeld: true, isDisputed: true });
    expect(() => {
      running().reversePayment(200_001);
    }).toThrow('actual');
  });
});

it('owes what arrived, without what went back, was kept or moved to an order', () => {
  const entry = (kind: IHoldPayment['kind'], amountVnd: number) => ({ kind, amountVnd }) as IHoldPayment;
  const entries = [
    entry('receipt', 500_000),
    entry('unallocated_receipt', 70_000),
    entry('refund_request', 1),
    entry('refund_approved', 1),
    entry('refund', 20_000),
    entry('reversal', 30_000),
    entry('forfeit', 10_000),
  ];
  expect(depositBalanceVnd(facts, entries)).toBe(510_000);
  expect(depositBalanceVnd({ ...facts, depositTransferredVnd: 470_000 }, entries)).toBe(40_000);
  expect(depositBalanceVnd({ ...facts, depositTransferredVnd: 900_000 }, entries)).toBe(0);
});
