import { expect, it } from 'vitest';
import { checkInReward, drawPrize, WHEEL_ROLLS } from '#modules/customers/loyalty/domain/points/daily-games.policy.js';
import { MISSION_POINTS } from '#modules/customers/loyalty/domain/points/mission.policy.js';
import { VOUCHER_REWARDS } from '#modules/customers/loyalty/domain/rewards/reward.policy.js';
import { LOYALTY_REWARDS, promotions } from './rules.js';

it('every day of a streak has its reward of today', () => {
  for (let day = 1; day <= 30; day++) {
    const { isFreeShipping, ...reward } = checkInReward(day);
    expect({ ...reward, freeship: isFreeShipping }).toEqual(promotions.checkinReward(day));
  }
});

it('every number of the wheel has its prize of today', () => {
  expect(WHEEL_ROLLS).toBe(1000);
  for (let roll = 0; roll < WHEEL_ROLLS; roll++) {
    const { index, label, prize } = promotions.wheelPrize(roll);
    expect(drawPrize(roll)).toEqual({ index, label, prize });
  }
});

it('every mission has its points of today', () => {
  const points = Object.entries(promotions.MISSIONS).map(([key, mission]) => [key, mission.points]);
  expect(Object.fromEntries(points)).toEqual(MISSION_POINTS);
});

it('the table of rewards is the one of today', () => {
  const byKey = (rows: readonly object[]) => new Map(rows.map((row) => [(row as { key: string }).key, row]));
  expect(byKey(VOUCHER_REWARDS)).toEqual(byKey(LOYALTY_REWARDS));
  expect(VOUCHER_REWARDS).toHaveLength(LOYALTY_REWARDS.length);
});
