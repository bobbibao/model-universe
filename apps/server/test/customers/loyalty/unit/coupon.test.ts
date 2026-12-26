import { memberTier } from '@mu/domain';
import { describe, expect, it } from 'vitest';
import { Coupon, type CouponSlot, type ICoupon } from '#modules/customers/loyalty/domain/coupons/coupon.entity.js';

const NOW = new Date('2026-12-23T03:00:00Z');
const day = (count: number) => new Date(NOW.getTime() + count * 86_400_000);
const coupon = (changes: Partial<ICoupon> = {}) =>
  Coupon.restore({
    id: 1,
    code: 'SALE10',
    source: 'admin',
    ownerUserId: null,
    isTemplate: false,
    isActive: true,
    startsAt: day(-1),
    expiresAt: day(1),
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
interface IUser {
  readonly userId?: number | null;
  readonly points?: number;
  readonly hasClaimed?: boolean;
  readonly subtotalVnd?: number;
}
const use = (
  changes: Partial<ICoupon>,
  { userId = 7, points = 0, hasClaimed = false, subtotalVnd = 1_000_000 }: IUser = {},
  slot: CouponSlot = 'discount',
) => {
  coupon(changes).assertUsable(slot, subtotalVnd, { userId, tier: memberTier(points), hasClaimed }, NOW);
};

describe('who can use a coupon', () => {
  it.each<[string, Partial<ICoupon>]>([
    ['PROMOTION_RETIRED', { code: 'D261212-12' }],
    ['COUPON_NOT_FOUND', { isTemplate: true }],
    ['COUPON_NOT_FOUND', { ownerUserId: 8 }],
    ['REWARD_UNAVAILABLE', { source: 'loyalty', ownerUserId: 7, reservedOrderId: 5 }],
    ['REWARD_UNAVAILABLE', { source: 'loyalty', ownerUserId: 7, reservedHoldId: 5 }],
    ['REWARD_UNAVAILABLE', { source: 'loyalty', ownerUserId: 7, usedAt: day(-1) }],
    ['COUPON_INACTIVE', { isActive: false }],
    ['VOUCHER_BUDGET', { budgetVnd: 100_000, budgetUsedVnd: 100_000 }],
    ['COUPON_NOT_STARTED', { startsAt: day(0.1) }],
    ['COUPON_EXPIRED', { expiresAt: day(-0.1) }],
    ['COUPON_USED_UP', { usageLimit: 3, usageCount: 3 }],
    ['MINIMUM_ORDER', { minOrderVnd: 1_000_001 }],
    ['VOUCHER_SLOT', { benefitType: 'freeship' }],
    ['VOUCHER_NOT_CLAIMED', { isClaimRequired: true }],
    ['VOUCHER_TIER', { minTier: 'BRONZE' }],
  ])('refuses with %s: %o', (reason, changes) => {
    expect(() => {
      use(changes);
    }).toThrow(expect.objectContaining({ reason }));
  });

  it('accepts everything at its limit', () => {
    use({
      ownerUserId: 7,
      startsAt: NOW,
      expiresAt: NOW,
      usageLimit: 3,
      usageCount: 2,
      budgetVnd: 100_000,
      budgetUsedVnd: 99_999,
      minOrderVnd: 1_000_000,
    });
    use({ isClaimRequired: true, minTier: 'BRONZE' }, { hasClaimed: true, points: 150 });
    use({ benefitType: 'freeship' }, { userId: null }, 'freeship');
  });

  it('asks a visitor to sign in for a saved code, and needs goods of the shop', () => {
    expect(() => {
      use({ isClaimRequired: true }, { userId: null });
    }).toThrow(expect.objectContaining({ code: 'unauthorized' }));
    expect(() => {
      use({}, { subtotalVnd: 0 });
    }).toThrow(expect.objectContaining({ reason: 'BENEFIT_CONFLICT' }));
  });

  it('checks the profit of every code but those the owner exempted', () => {
    const codes = ['SALE10', 'MEMBER-12', 'FREESHIP30', 'FREESHIP50', 'MEMBER-MONTHLY', 'XMEMBER-12'];
    expect(codes.map((code) => coupon({ code }).voucher.isGuarded)).toEqual([true, false, false, false, true, true]);
  });
});

describe('the use of a coupon', () => {
  const order = { type: 'order', id: 5 } as const;
  const hold = { type: 'hold', id: 6 } as const;

  it('of everybody counts, and is given back', () => {
    const shared = coupon({ usageCount: 2, budgetVnd: 100_000, budgetUsedVnd: 10_000 });
    shared.reserve(order, 90_000);
    expect(shared.props).toMatchObject({ usageCount: 3, budgetUsedVnd: 100_000, reservedOrderId: null });
    shared.release(order, 90_000);
    expect(shared.props).toMatchObject({ usageCount: 2, budgetUsedVnd: 10_000 });
    expect(() => {
      shared.reserve(order, 90_001);
    }).toThrow(expect.objectContaining({ reason: 'VOUCHER_BUDGET' }));
  });

  it('of a member is kept for one order or hold', () => {
    const reward = coupon({ source: 'loyalty', ownerUserId: 7 });
    reward.reserve(hold, 50_000);
    expect(reward.props).toMatchObject({ reservedHoldId: 6, usageCount: 0 });
    reward.release(order, 50_000);
    expect(reward.props.reservedHoldId).toBe(6);
    reward.moveToOrder(6, 5);
    expect(reward.props).toMatchObject({ reservedHoldId: null, reservedOrderId: 5 });
    reward.release(order, 50_000);
    expect(reward.props.reservedOrderId).toBeNull();
  });
});
