import { expect, it } from 'vitest';
import { FIRST_PRIZES } from '#database/migrations/0011-wheel-prizes.js';
import { checkInReward } from '#modules/customers/loyalty/domain/points/daily-games.policy.js';
import { MISSION_POINTS } from '#modules/customers/loyalty/domain/points/mission.policy.js';
import { drawPrize, rollsOf } from '#modules/customers/loyalty/domain/points/wheel.policy.js';
import { VOUCHER_REWARDS } from '#modules/customers/loyalty/domain/rewards/reward.policy.js';
import { LOYALTY_REWARDS, promotions } from './rules.js';

it('every day of a streak has its reward of today', () => {
  for (let day = 1; day <= 30; day++) {
    const { isFreeShipping, ...reward } = checkInReward(day);
    expect({ ...reward, freeship: isFreeShipping }).toEqual(promotions.checkinReward(day));
  }
});

it('every number of the wheel has its prize of today', () => {
  expect(rollsOf(FIRST_PRIZES)).toBe(1000);
  for (let roll = 0; roll < 1000; roll++) {
    const { index, label, prize } = promotions.wheelPrize(roll);
    const drawn = drawPrize(FIRST_PRIZES, roll);
    expect(drawn).toMatchObject({ label, prize });
    expect(FIRST_PRIZES.indexOf(drawn)).toBe(index);
  }
});

it('every mission has its points of today, but a review gives less and a code for friends replaces sharing', () => {
  const points = Object.entries(promotions.MISSIONS).map(([key, mission]) => [key, mission.points]);
  expect(Object.fromEntries(points)).toEqual({ ...MISSION_POINTS, review: 15, share: 5 });
});

it('the table of rewards is the one of today', () => {
  const byKey = (rows: readonly object[]) => new Map(rows.map((row) => [(row as { key: string }).key, row]));
  expect(byKey(VOUCHER_REWARDS)).toEqual(byKey(LOYALTY_REWARDS));
  expect(VOUCHER_REWARDS).toHaveLength(LOYALTY_REWARDS.length);
});
