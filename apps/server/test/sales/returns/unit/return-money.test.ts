import { describe, expect, it } from 'vitest';
import {
  assertGoodsLeft,
  assertReportable,
  type ISale,
  paidForUnits,
  paidPerLine,
  returnDeadline,
  returnRefusal,
} from '#modules/sales/returns/domain/return.policy.js';
import type { IReturnLine } from '#modules/sales/returns/domain/return.entity.js';
import {
  allocateToReturned,
  assertRefundPossible,
  type IRefundableSale,
  type IRefundAmounts,
  isSameRefund,
  refundLeft,
} from '#modules/sales/returns/domain/sale-refund.policy.js';
import { assertRefundOffer } from '#modules/sales/returns/domain/support-offer.policy.js';

const now = new Date('2026-06-01T00:00:00Z');
const hoursAgo = (hours: number) => new Date(now.getTime() - hours * 3_600_000);
/** Three units of 100,000 and one of 700,000, less a discount of 100,000. */
const sale: IRefundableSale = {
  status: 'DELIVERED',
  paymentStatus: 'PAID',
  deliveredAt: hoursAgo(10),
  returnWindowHours: 24,
  subtotalVnd: 1_000_000,
  discountVnd: 100_000,
  shippingFeeVnd: 30_000,
  shippingDiscountVnd: 0,
  lines: [
    { id: 1, productName: 'A', quantity: 3, unitPriceVnd: 100_000 },
    { id: 2, productName: 'B', quantity: 1, unitPriceVnd: 700_000 },
  ],
};
const refund = (merchandiseVnd: number, more: Partial<IRefundAmounts> = {}): IRefundAmounts => ({
  merchandiseVnd,
  shippingVnd: 0,
  lineRefunds: null,
  ...more,
});
const back = (orderItemId: number, quantity: number): IReturnLine => ({
  id: orderItemId * 10,
  orderItemId,
  quantity,
  reason: 'defective',
  condition: null,
  refundAmountVnd: null,
  restockedAt: null,
});

describe('what was paid', () => {
  it('is the value of a line less its share of the discount', () => {
    expect([...paidPerLine(sale)]).toEqual([
      [1, 270_000],
      [2, 630_000],
    ]);
    expect(paidForUnits(sale, 1, 2)).toBe(180_000);
    expect(paidForUnits(sale, 9, 1)).toBe(0);
  });

  it('is rounded down for some of the units', () => {
    const odd: ISale = { ...sale, subtotalVnd: 300_000, discountVnd: 1, lines: sale.lines.slice(0, 1) };
    expect(paidForUnits(odd, 1, 1)).toBe(99_999);
  });

  it('is never below nothing when the discount is more than the goods', () => {
    expect([...paidPerLine({ ...sale, discountVnd: 2_000_000 }).values()]).toEqual([0, 0]);
  });
});

describe('the window', () => {
  it('ends 24 hours after the delivery', () => {
    expect(returnDeadline(sale)).toEqual(hoursAgo(-14));
    expect(returnRefusal({ ...sale, deliveredAt: hoursAgo(24) }, now)).toBeNull();
    expect(returnRefusal({ ...sale, deliveredAt: new Date(hoursAgo(24).getTime() - 1) }, now)).toBe('window_ended');
    expect(returnRefusal({ ...sale, status: 'SHIPPED' }, now)).toBe('not_delivered');
  });

  it('stays as long as an older order was promised', () => {
    const older = { ...sale, deliveredAt: hoursAgo(20 * 24), returnWindowHours: 720 };
    expect(returnRefusal(older, now)).toBeNull();
    expect(returnDeadline(older)).toEqual(hoursAgo(-10 * 24));
  });

  it('counts what earlier returns took', () => {
    const wanted = (quantity: number) => [{ orderItemId: 1, quantity, reason: 'other' as const }];
    const requested = new Map([[1, 2]]);
    expect(() => {
      assertGoodsLeft(sale, requested, wanted(1));
    }).not.toThrow();
    expect(() => {
      assertGoodsLeft(sale, requested, wanted(2));
    }).toThrow('at most 1');
    expect(() => {
      assertGoodsLeft(sale, new Map(), [...wanted(1), ...wanted(1)]);
    }).toThrow('once');
  });
});

it('is open to the shop after the time of the customer, but never before the delivery', () => {
  const late = new Date((returnDeadline(sale)?.getTime() ?? 0) + 1);
  expect(() => {
    assertReportable(sale, late);
  }).toThrow('Write to the shop');
  expect(() => {
    assertReportable(sale, late, true);
  }).not.toThrow();
  expect(() => {
    assertReportable({ ...sale, status: 'SHIPPED' }, late, true);
  }).toThrow('Only delivered');
});

describe('a refund of a sale', () => {
  const possible = (wanted: IRefundAmounts, earlier: readonly IRefundAmounts[] = [], of = sale) => {
    assertRefundPossible(of, earlier, wanted);
    return true;
  };

  it('is never more than was paid, together with the earlier ones', () => {
    expect(possible(refund(900_000, { shippingVnd: 30_000 }))).toBe(true);
    expect(() => possible(refund(900_001))).toThrow('More');
    expect(() => possible(refund(0, { shippingVnd: 30_001 }))).toThrow('More');
    expect(possible(refund(400_000), [refund(500_000)])).toBe(true);
    expect(() => possible(refund(400_001), [refund(500_000)])).toThrow('More');
    expect(() => possible(refund(0, { shippingVnd: 1 }), [refund(0, { shippingVnd: 30_000 })])).toThrow('More');
  });

  it('gives of the delivery only what the customer paid of it', () => {
    const withVoucher = { ...sale, shippingDiscountVnd: 20_000 };
    expect(possible(refund(0, { shippingVnd: 10_000 }), [], withVoucher)).toBe(true);
    expect(() => possible(refund(0, { shippingVnd: 10_001 }), [], withVoucher)).toThrow('More');
    const free = { ...sale, shippingDiscountVnd: 30_000 };
    expect(refundLeft(free, [])).toEqual({ merchandiseVnd: 900_000, shippingVnd: 0 });
    // More went back once than may go now; the goods are not affected.
    expect(possible(refund(900_000), [refund(0, { shippingVnd: 30_000 })], free)).toBe(true);
  });

  it('needs a delivered and paid order', () => {
    expect(() => possible(refund(1), [], { ...sale, paymentStatus: 'PENDING' })).toThrow('delivered and paid');
    expect(() => possible(refund(1), [], { ...sale, status: 'CANCELLED' })).toThrow('delivered and paid');
  });

  it('keeps every line within its own price', () => {
    const line = (orderItemId: number, merchandiseVnd: number) =>
      refund(merchandiseVnd, { lineRefunds: [{ orderItemId, merchandiseVnd }] });
    expect(possible(line(1, 270_000))).toBe(true);
    expect(() => possible(line(1, 270_001))).toThrow('than the customer paid for it');
    expect(() => possible(line(1, 1), [line(1, 270_000)])).toThrow('than the customer paid for it');
    expect(possible(line(2, 1), [line(1, 270_000)])).toBe(true);
    expect(() => possible(line(9, 1))).toThrow('does not belong');
    expect(() => possible({ ...line(1, 10), merchandiseVnd: 11 })).toThrow('whole refund');
    expect(() => possible(line(1, 1), [refund(5)])).toThrow('for which goods');
  });

  it('is divided over the returned goods by what is left of their price', () => {
    expect(allocateToReturned(450_000, sale, [back(1, 3), back(2, 1)], [])).toEqual([
      { orderItemId: 1, merchandiseVnd: 135_000 },
      { orderItemId: 2, merchandiseVnd: 315_000 },
    ]);
    const earlier = [refund(270_000, { lineRefunds: [{ orderItemId: 1, merchandiseVnd: 270_000 }] })];
    expect(allocateToReturned(630_000, sale, [back(1, 3), back(2, 1)], earlier)).toEqual([
      { orderItemId: 1, merchandiseVnd: 0 },
      { orderItemId: 2, merchandiseVnd: 630_000 },
    ]);
    expect(() => allocateToReturned(90_001, sale, [back(1, 1)], [])).toThrow('what is left');
  });

  it('is the same one whatever the order of its lines', () => {
    const lines = [
      { orderItemId: 1, merchandiseVnd: 1 },
      { orderItemId: 2, merchandiseVnd: 2 },
    ];
    expect(isSameRefund(refund(3, { lineRefunds: lines }), refund(3, { lineRefunds: [...lines].reverse() }))).toBe(
      true,
    );
    expect(isSameRefund(refund(3), refund(3, { lineRefunds: lines }))).toBe(false);
    expect(isSameRefund(refund(3), refund(3, { shippingVnd: 1 }))).toBe(false);
  });
});

describe('an offer of money', () => {
  const offer = (outcome: 'partial_refund' | 'full_refund', refundVnd: number, returned = [back(1, 3), back(2, 1)]) => {
    assertRefundOffer({ outcome, refundVnd }, sale, returned);
    return true;
  };

  it('is at most the price of the goods', () => {
    expect(offer('partial_refund', 900_000)).toBe(true);
    expect(() => offer('partial_refund', 900_001)).toThrow('From 1 to 900000');
    expect(() => {
      assertRefundOffer({ outcome: 'compensation', refundVnd: 1 }, { ...sale, paymentStatus: 'PENDING' }, []);
    }).toThrow('paid');
  });

  it('is full only for all goods and the whole price', () => {
    expect(offer('full_refund', 900_000)).toBe(true);
    expect(() => offer('full_refund', 899_999)).toThrow('full refund');
    expect(() => offer('full_refund', 900_000, [back(1, 2), back(2, 1)])).toThrow('full refund');
  });
});
