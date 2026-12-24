import { describe, expect, it } from 'vitest';
import type { IOrder, OrderStatus } from '#modules/sales/orders/domain/order.entity.js';
import { createdAt, order } from '#test/fakes/order.js';

describe('upfront money', () => {
  it('leaves the rest to cash on delivery', () => {
    const deposit = order();
    deposit.receiveUpfront(200_000);
    expect(deposit.props).toMatchObject({
      prepaidVnd: 200_000,
      paymentSource: 'TRANSFER_PLUS_COD',
      paymentStatus: 'PENDING',
      requiresCollectionConfirmation: true,
    });
  });

  it('settles the order when it covers the total, also after a deposit', () => {
    const settled = order({ prepaidVnd: 200_000 });
    settled.receiveUpfront(1_000_000);
    expect(settled.props).toMatchObject({
      paymentSource: 'BANK_TRANSFER',
      paymentStatus: 'PAID',
      requiresCollectionConfirmation: false,
    });
    expect(settled.isCompleted).toBe(false);
  });

  it.each<[string, Partial<IOrder>, number]>([
    ['a cancelled order', { status: 'CANCELLED' }, 200_000],
    ['a shipped order', { status: 'SHIPPED' }, 200_000],
    ['an order without a payment plan', { paymentPlan: null }, 200_000],
    ['more than the total', {}, 1_000_001],
    ['no new money', { prepaidVnd: 200_000 }, 200_000],
  ])('is refused for %s', (_, facts, receivedVnd) => {
    expect(() => {
      order(facts).receiveUpfront(receivedVnd);
    }).toThrow('cannot take this payment');
  });
});

describe('cash on delivery', () => {
  it('completes a delivered order once', () => {
    const delivered = order({ status: 'DELIVERED', prepaidVnd: 200_000 });
    expect(delivered.isCompleted).toBe(false);
    delivered.confirmCollection();
    expect(delivered.isCompleted).toBe(true);
    expect(() => {
      delivered.confirmCollection();
    }).toThrow('Only an unpaid delivered order');
  });

  it.each<OrderStatus>(['PROCESSING', 'SHIPPED', 'CANCELLED'])('is refused while the order is %s', (status) => {
    expect(() => {
      order({ status }).confirmCollection();
    }).toThrow('Only an unpaid delivered order');
  });
});

it('can be paid for 24 hours when it has no deadline of its own', () => {
  expect(order().paymentDeadline).toEqual(new Date('2026-12-02T00:00:00Z'));
  expect(order({ paymentDueAt: createdAt }).paymentDeadline).toEqual(createdAt);
});
