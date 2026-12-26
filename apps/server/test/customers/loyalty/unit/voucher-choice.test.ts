import { describe, expect, it } from 'vitest';
import { Coupon, type ICoupon } from '#modules/customers/loyalty/domain/coupons/coupon.entity.js';
import {
  bestVoucher,
  type IVoucherResult,
  missingVnd,
} from '#modules/customers/loyalty/domain/coupons/voucher-choice.policy.js';

const coupon = (changes: Partial<ICoupon>) =>
  Coupon.restore({
    id: 1,
    code: 'SALE10',
    source: 'admin',
    ownerUserId: null,
    isTemplate: false,
    isActive: true,
    startsAt: new Date('2026-12-01'),
    expiresAt: new Date('2026-12-31'),
    benefitType: 'discount',
    discountPercent: 10,
    fixedAmountVnd: 0,
    maxDiscountVnd: null,
    maxShippingVnd: null,
    minOrderVnd: 0,
    cartType: 'any',
    eligibleSkus: null,
    excludedSkus: null,
    minTier: null,
    isClaimRequired: false,
    usageLimit: null,
    usageCount: 0,
    budgetVnd: null,
    budgetUsedVnd: 0,
    reservedOrderId: null,
    reservedHoldId: null,
    usedAt: null,
    ...changes,
  });
const result = (changes: Partial<ICoupon>, outcome: Partial<IVoucherResult> = {}): IVoucherResult => ({
  coupon: coupon(changes),
  refusal: null,
  discountVnd: 10,
  rankDiscountVnd: 0,
  rankRefusal: null,
  ...outcome,
});
const best = (...results: IVoucherResult[]) => bestVoucher(results, 'discount')?.coupon.props.code;

describe('bestVoucher', () => {
  it('saves the most with the benefit of the tier', () => {
    expect(best(result({ code: 'A' }, { discountVnd: 15 }), result({ code: 'B' }, { rankDiscountVnd: 6 }))).toBe('B');
  });

  it('prefers a code that cost no points, then the one that ends first', () => {
    const soon = { expiresAt: new Date('2026-12-25') };
    expect(best(result({ code: 'A', source: 'loyalty', ...soon }), result({ code: 'B' }))).toBe('B');
    expect(best(result({ code: 'A' }), result({ code: 'B', ...soon }))).toBe('B');
  });

  it('leaves out refused codes and free shipping', () => {
    expect(best(result({}, { refusal: 'CART_TYPE' }), result({ benefitType: 'freeship' }))).toBeUndefined();
  });
});

it('counts only the goods of the code towards its minimum', () => {
  const lines = [
    { sku: 'A', unitVnd: 100, quantity: 2 },
    { sku: 'B', unitVnd: 50, quantity: 1 },
  ];
  expect(missingVnd(coupon({ minOrderVnd: 300 }), lines)).toBe(50);
  expect(missingVnd(coupon({ minOrderVnd: 300, eligibleSkus: ['A'] }), lines)).toBe(100);
  expect(missingVnd(coupon({ minOrderVnd: 300, excludedSkus: ['A'] }), lines)).toBe(250);
  expect(missingVnd(coupon({ minOrderVnd: 250 }), lines)).toBe(0);
});
