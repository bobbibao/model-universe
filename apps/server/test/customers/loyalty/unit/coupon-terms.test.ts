import { describe, expect, it } from 'vitest';
import {
  assertEditable,
  assertTerms,
  type ICouponTerms,
  renewal,
  settleTerms,
  standingOffers,
} from '#modules/customers/loyalty/domain/coupons/coupon-terms.policy.js';

const NOW = new Date('2026-12-24T03:00:00Z');
const day = (count: number) => new Date(NOW.getTime() + count * 86_400_000);
const terms = (changes: Partial<ICouponTerms> = {}): ICouponTerms => ({
  code: 'SALE10',
  title: '-',
  description: null,
  kind: 'standard',
  benefitType: 'discount',
  discountPercent: 10,
  maxDiscountVnd: null,
  maxShippingVnd: null,
  minOrderVnd: 0,
  cartType: 'any',
  eligibleSkus: null,
  excludedSkus: null,
  minTier: null,
  usageLimit: null,
  budgetVnd: null,
  isClaimRequired: false,
  claimLimit: null,
  isPublic: true,
  isProfitGuarded: false,
  isActive: true,
  startsAt: NOW,
  expiresAt: day(1),
  ...changes,
});
const isAccepted = (changes: Partial<ICouponTerms>, used?: Parameters<typeof assertTerms>[1]) => {
  try {
    assertTerms(settleTerms(terms(changes)), used);
    return true;
  } catch {
    return false;
  }
};

describe('settleTerms', () => {
  it('keeps a template hidden, guarded and not to be saved', () => {
    const template = { kind: 'member_template', isClaimRequired: true, isPublic: true } as const;
    expect(settleTerms(terms(template))).toMatchObject({
      isClaimRequired: false,
      isPublic: false,
      isProfitGuarded: true,
    });
  });

  it('drops what the kind of code does not use', () => {
    expect(settleTerms(terms({ maxShippingVnd: 30_000, claimLimit: 5, minTier: 'MEMBER' }))).toMatchObject({
      maxShippingVnd: null,
      claimLimit: null,
      minTier: null,
    });
    expect(settleTerms(terms({ benefitType: 'freeship', maxShippingVnd: 30_000 })).discountPercent).toBe(0);
  });
});

describe('assertTerms', () => {
  it.each([
    [{ discountPercent: 0 }, false],
    [{ discountPercent: 1 }, true],
    [{ discountPercent: 100 }, true],
    [{ discountPercent: 7, isProfitGuarded: true }, false],
    [{ discountPercent: 8, isProfitGuarded: true }, true],
    [{ discountPercent: 25, isProfitGuarded: true }, true],
    [{ discountPercent: 26, isProfitGuarded: true }, false],
    [{ discountPercent: 26, kind: 'member_template' }, false],
    [{ benefitType: 'freeship' }, false],
    [{ benefitType: 'freeship', maxShippingVnd: 30_000, isProfitGuarded: true }, true],
    [{ expiresAt: NOW }, true],
    [{ expiresAt: day(-1) }, false],
  ] as const)('%j is accepted: %s', (changes, expected) => {
    expect(isAccepted(changes)).toBe(expected);
  });

  it('does not go below what customers used already', () => {
    const used = { usageCount: 3, budgetUsedVnd: 100_000 };
    expect(isAccepted({ usageLimit: 3, budgetVnd: 100_000 }, used)).toBe(true);
    expect(isAccepted({ usageLimit: 2 }, used)).toBe(false);
    expect(isAccepted({ budgetVnd: 99_999 }, used)).toBe(false);
  });
});

it('leaves what a member holds alone', () => {
  for (const source of ['loyalty', 'member'])
    expect(() => {
      assertEditable({ source });
    }).toThrow();
  expect(() => {
    assertEditable({ source: 'admin' });
  }).not.toThrow();
});

it('always offers the two free shipping codes and the member price', () => {
  const offers = standingOffers(NOW);
  expect(offers).toMatchObject([
    {
      code: 'FREESHIP30',
      title: 'Freeship 30K',
      description: 'Giảm tới 30.000đ phí vận chuyển cho đơn từ 500.000đ.',
      maxShippingVnd: 30_000,
      minOrderVnd: 500_000,
      isPublic: true,
    },
    { code: 'FREESHIP50', maxShippingVnd: 50_000, minOrderVnd: 2_000_000, isPublic: true },
    { code: 'MEMBER-MONTHLY', kind: 'member_template', discountPercent: 10, isPublic: false },
  ]);
  for (const offer of offers) {
    expect(offer).toEqual(settleTerms(offer));
    assertTerms(offer);
    expect(offer).toMatchObject({ isProfitGuarded: true, startsAt: NOW, expiresAt: day(365) });
  }
  expect(renewal(NOW)).toEqual({ endingBefore: day(30), until: day(365) });
});
