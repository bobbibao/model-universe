import { describe, expect, it } from 'vitest';
import {
  checkInCoupon,
  checkInReward,
  nextCheckIn,
  shopDate,
} from '#modules/customers/loyalty/domain/points/daily-games.policy.js';
import { isMission } from '#modules/customers/loyalty/domain/points/mission.policy.js';

const NOW = new Date('2026-12-23T18:00:00Z');

it('gives the points of the seven days of a streak, and free shipping on the last', () => {
  const week = [1, 2, 3, 4, 5, 6, 7, 8].map(checkInReward);
  expect(week.map(({ points }) => points)).toEqual([1, 1, 2, 2, 3, 3, 5, 1]);
  expect(week.map(({ isFreeShipping }) => isFreeShipping).indexOf(true)).toBe(6);
  expect(week.filter(({ isFreeShipping }) => isFreeShipping)).toHaveLength(1);
});

it('knows the missions by their own names only', () => {
  expect(['review', 'toString'].map(isMission)).toEqual([true, false]);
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
