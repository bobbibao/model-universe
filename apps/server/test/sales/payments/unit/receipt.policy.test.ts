import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { IPayableSnapshot } from '#modules/sales/payments/domain/payable-snapshot.interface.js';
import {
  collectionRefusal,
  isUpfrontPaid,
  nextPrepaymentKind,
  prepaymentRefusal,
  splitTransfer,
} from '#modules/sales/payments/domain/receipt.policy.js';

const order = (facts: Partial<IPayableSnapshot> = {}): IPayableSnapshot => ({
  ownerUserId: 1,
  totalVnd: 1_000_000,
  prepaidVnd: 0,
  upfrontDueVnd: 200_000,
  isOpen: true,
  isCancelled: false,
  cancellationFeeVnd: 0,
  hasWaybill: false,
  awaitsCollection: false,
  paymentDueAt: new Date(),
  buyer: { name: 'Nguyễn Văn A', phone: '0900000000', email: null },
  ...facts,
});

/** An order as the shop can have it: the upfront amount is part of the total, the received money never above it. */
const anyOrder = fc
  .tuple(fc.integer({ min: 1, max: 2_000_000_000 }), fc.nat(), fc.nat(), fc.boolean(), fc.boolean())
  .map(([totalVnd, due, paid, isOpen, hasWaybill]) => {
    const upfrontDueVnd = 1 + (due % totalVnd);
    const prepaidVnd = paid % 2 ? upfrontDueVnd + (paid % (totalVnd - upfrontDueVnd + 1)) : 0;
    return order({ totalVnd, upfrontDueVnd, prepaidVnd, isOpen, hasWaybill });
  });
const anyAmount = fc.integer({ min: 1, max: 2_000_000_000 });

describe('money properties', () => {
  it('splits a transfer without losing or inventing a đồng, and never beyond the total', () => {
    void fc.assert(
      fc.property(anyOrder, anyAmount, (payable, transferredVnd) => {
        const { appliedVnd, excessVnd } = splitTransfer(payable, transferredVnd);
        expect(appliedVnd + excessVnd).toBe(transferredVnd);
        expect(excessVnd).toBeGreaterThanOrEqual(0);
        expect(payable.prepaidVnd + appliedVnd).toBeLessThanOrEqual(payable.totalVnd);
      }),
    );
  });

  it('accepts only money that keeps the order between its upfront amount and its total', () => {
    void fc.assert(
      fc.property(anyOrder, anyAmount, fc.constantFrom('receipt', 'topup'), (payable, amountVnd, kind) => {
        if (prepaymentRefusal(payable, kind, amountVnd)) return;
        const prepaidVnd = payable.prepaidVnd + amountVnd;
        expect(payable.isOpen).toBe(true);
        expect(kind).toBe(nextPrepaymentKind('order', payable));
        expect(prepaidVnd).toBeLessThanOrEqual(payable.totalVnd);
        expect(isUpfrontPaid({ ...payable, prepaidVnd })).toBe(true);
      }),
    );
  });
});

describe('the upfront transfer', () => {
  it.each([200_000, 700_000, 1_000_000])('accepts %i of a deposit of 200,000 on 1,000,000', (amountVnd) => {
    expect(prepaymentRefusal(order(), 'receipt', amountVnd)).toBeNull();
  });

  it.each([199_999, 1_000_001])('refuses %i', (amountVnd) => {
    expect(prepaymentRefusal(order(), 'receipt', amountVnd)).toMatchObject({ reason: 'PREPAYMENT_AMOUNT' });
  });

  it('is recorded once, and only while the order is open', () => {
    expect(prepaymentRefusal(order({ prepaidVnd: 200_000 }), 'receipt', 300_000)?.message).toMatch(/already recorded/);
    expect(prepaymentRefusal(order({ isOpen: false }), 'receipt', 200_000)?.message).toMatch(/awaiting shipment/);
  });
});

describe('a top-up', () => {
  const paid = { prepaidVnd: 200_000 };

  it('takes at most the remainder', () => {
    expect(prepaymentRefusal(order(paid), 'topup', 800_000)).toBeNull();
    expect(prepaymentRefusal(order(paid), 'topup', 800_001)).toMatchObject({ reason: 'PREPAYMENT_AMOUNT' });
  });

  it('needs the receipt first, and no waybill yet', () => {
    expect(prepaymentRefusal(order(), 'topup', 100_000)?.message).toMatch(/upfront transfer first/);
    expect(prepaymentRefusal(order({ ...paid, isOpen: false }), 'topup', 100_000)).not.toBeNull();
    expect(prepaymentRefusal(order({ ...paid, hasWaybill: true }), 'topup', 100_000)).toMatchObject({
      reason: 'WAYBILL_EXISTS',
    });
  });
});

describe('cash on delivery', () => {
  const delivered = { isOpen: false, awaitsCollection: true, prepaidVnd: 200_000 };

  it('is exactly the remainder of a delivered, unpaid order', () => {
    expect(collectionRefusal(order(delivered), 800_000)).toBeNull();
    expect(collectionRefusal(order(delivered), 799_999)).toMatchObject({ reason: 'COLLECTION_AMOUNT' });
    expect(collectionRefusal(order(delivered), 1_000_000)).toMatchObject({ reason: 'COLLECTION_AMOUNT' });
    expect(collectionRefusal(order({ ...delivered, awaitsCollection: false }), 800_000)?.message).toMatch(/delivered/);
  });
});
