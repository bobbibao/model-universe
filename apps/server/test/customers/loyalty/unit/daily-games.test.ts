import { describe, expect, it, vi } from 'vitest';
import {
  checkInCoupon,
  checkInReward,
  drawPrize,
  nextCheckIn,
  prizeCoupon,
  shopDate,
  WHEEL_ROLLS,
} from '#modules/customers/loyalty/domain/missions/daily-games.policy.js';
import { isMission, MISSION_POINTS } from '#modules/customers/loyalty/domain/missions/mission.policy.js';

interface ITodaysPromotions {
  readonly checkinReward: (day: number) => { day: number; points: number; freeship: boolean };
  readonly wheelPrize: (roll: number) => { index: number; label: string; prize: object };
  readonly MISSIONS: Readonly<Record<string, { points: number }>>;
}
const todaysShop = () => vi.importActual<ITodaysPromotions>('../../../../../web-ecommerce/src/shared/promotions.ts');
const NOW = new Date('2026-12-23T18:00:00Z');

describe('the rewards are the ones of the shop today', () => {
  it('for every day of a streak', async () => {
    const { checkinReward } = await todaysShop();
    for (let day = 1; day <= 30; day++) {
      const { isFreeShipping, ...reward } = checkInReward(day);
      expect({ ...reward, freeship: isFreeShipping }).toEqual(checkinReward(day));
    }
  });

  it('for every number of the wheel', async () => {
    const { wheelPrize } = await todaysShop();
    expect(WHEEL_ROLLS).toBe(1000);
    for (let roll = 0; roll < WHEEL_ROLLS; roll++) {
      const { index, label, prize } = wheelPrize(roll);
      expect(drawPrize(roll)).toEqual({ index, label, prize });
    }
    expect(() => drawPrize(WHEEL_ROLLS)).toThrow(RangeError);
  });

  it('for every mission', async () => {
    const { MISSIONS } = await todaysShop();
    expect(Object.fromEntries(Object.entries(MISSIONS).map(([key, { points }]) => [key, points]))).toEqual(
      MISSION_POINTS,
    );
    expect(['share', 'toString'].map(isMission)).toEqual([true, false]);
  });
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
