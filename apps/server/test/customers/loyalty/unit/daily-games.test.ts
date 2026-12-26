import { describe, expect, it } from 'vitest';
import {
  checkInCoupon,
  checkInReward,
  drawPrize,
  nextCheckIn,
  prizeCoupon,
  shopDate,
  WHEEL_ROLLS,
} from '#modules/customers/loyalty/domain/points/daily-games.policy.js';
import { isMission } from '#modules/customers/loyalty/domain/points/mission.policy.js';

const NOW = new Date('2026-12-23T18:00:00Z');

it('gives the points of the seven days of a streak, and free shipping on the last', () => {
  const week = [1, 2, 3, 4, 5, 6, 7, 8].map(checkInReward);
  expect(week.map(({ points }) => points)).toEqual([1, 1, 2, 2, 3, 3, 5, 1]);
  expect(week.map(({ isFreeShipping }) => isFreeShipping).indexOf(true)).toBe(6);
  expect(week.filter(({ isFreeShipping }) => isFreeShipping)).toHaveLength(1);
});

it('draws every prize as often as the shop announced', () => {
  const drawn = new Map<string, number>();
  for (let roll = 0; roll < WHEEL_ROLLS; roll++) {
    const { label } = drawPrize(roll);
    drawn.set(label, (drawn.get(label) ?? 0) + 1);
  }
  expect(Object.fromEntries(drawn)).toEqual({
    '+2 điểm': 300,
    '+5 điểm': 150,
    '+20 điểm': 40,
    'Freeship 30K': 160,
    'Giảm 3%': 110,
    'Giảm 5%': 40,
    'Chúc may mắn': 200,
  });
  expect(() => drawPrize(WHEEL_ROLLS)).toThrow(RangeError);
});

it('knows the missions by their own names only', () => {
  expect(['share', 'toString'].map(isMission)).toEqual([true, false]);
});

describe('a check-in', () => {
  it('counts the days of the shop, which change at 17:00 UTC', () => {
    expect([shopDate(new Date('2026-12-23T16:59:59Z')), shopDate(NOW)]).toEqual(['2026-12-23', '2026-12-24']);
  });

  it('goes on after yesterday, starts again after a missed day, and is once a day', () => {
    expect(nextCheckIn(null, NOW)).toEqual({ date: '2026-12-24', streak: 1 });
    expect(nextCheckIn({ date: '2026-12-23', streak: 6 }, NOW)).toEqual({ date: '2026-12-24', streak: 7 });
    expect(nextCheckIn({ date: '2026-12-22', streak: 6 }, NOW)).toEqual({ date: '2026-12-24', streak: 1 });
    expect(nextCheckIn({ date: '2026-12-24', streak: 6 }, NOW)).toBeNull();
  });

  it('gives free shipping for 14 days on the seventh day', () => {
    expect(checkInCoupon(7, NOW)).toMatchObject({
      code: 'CHK261224-7',
      benefitType: 'freeship',
      maxShippingVnd: 30_000,
      minOrderVnd: 300_000,
      isProfitGuarded: true,
      expiresAt: new Date('2027-01-06T18:00:00Z'),
    });
  });
});

describe('the prize of the wheel', () => {
  it('is a voucher for 7 days, free shipping, or no coupon', () => {
    expect(prizeCoupon(drawPrize(650), 7, NOW)).toMatchObject({
      code: 'WVC261224-7',
      benefitType: 'discount',
      discountPercent: 3,
      maxDiscountVnd: 50_000,
      minOrderVnd: 500_000,
      expiresAt: new Date('2026-12-30T18:00:00Z'),
    });
    expect(prizeCoupon(drawPrize(490), 7, NOW)).toMatchObject({ code: 'WFS261224-7', benefitType: 'freeship' });
    expect([0, 999].map((roll) => prizeCoupon(drawPrize(roll), 7, NOW))).toEqual([null, null]);
  });
});
