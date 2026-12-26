import { describe, expect, it } from 'vitest';
import {
  depositOf,
  type ICartAmounts,
  type IPaymentChoice,
  orderTotals,
} from '#modules/sales/checkout/domain/checkout/order-totals.js';

const amounts: ICartAmounts = {
  subtotalVnd: 1_000_000,
  discountVnd: 100_000,
  shippingFeeVnd: 30_000,
  shippingDiscountVnd: 10_000,
};
const TOTAL = 920_000;
const choice = (change: Partial<IPaymentChoice> = {}): IPaymentChoice => ({
  paymentPlan: 'deposit',
  depositVnd: null,
  expectedTotalVnd: TOTAL,
  ...change,
});

describe('the totals of an order', () => {
  it('ask for a tenth of the goods after the voucher', () => {
    expect(orderTotals(amounts, choice(), 50_000_000)).toMatchObject({ totalVnd: TOTAL, upfrontDueVnd: 90_000 });
  });

  it('ask for everything when the customer pays in full, and still name the deposit', () => {
    const totals = orderTotals(amounts, choice({ paymentPlan: 'full' }), 50_000_000);
    expect(totals).toMatchObject({ upfrontDueVnd: TOTAL, depositDueVnd: 90_000 });
  });

  it('never ask for less than the fee of the carrier', () => {
    const dear = { ...amounts, shippingFeeVnd: 150_000 };
    expect(orderTotals(dear, choice({ expectedTotalVnd: 1_040_000 }), 50_000_000).upfrontDueVnd).toBe(150_000);
  });

  it.each([null, 500_000, 50_000_000])('ask for the deposit the cart shows, with a limit of %s', (limit) => {
    expect(depositOf(amounts, limit)).toBe(orderTotals(amounts, choice(), limit).upfrontDueVnd);
  });

  it('ask for what the carrier cannot collect', () => {
    expect(orderTotals(amounts, choice(), 500_000).upfrontDueVnd).toBe(TOTAL - 500_000);
    expect(orderTotals(amounts, choice(), null).upfrontDueVnd).toBe(90_000);
  });

  it.each([
    ['another total than the customer saw', amounts, { expectedTotalVnd: TOTAL - 1 }, 'PRICE_CHANGED'],
    ['another deposit than the shop asks', amounts, { depositVnd: 89_999 }, 'DEPOSIT_INVALID'],
    ['no goods', { ...amounts, subtotalVnd: 0 }, {}, undefined],
    ['more than an order can hold', { ...amounts, subtotalVnd: 2_147_483_648 }, {}, undefined],
  ] as const)('refuse %s', (_, cart, change, reason) => {
    expect(() => orderTotals(cart, choice(change), null)).toThrow(expect.objectContaining({ reason }));
  });
});
