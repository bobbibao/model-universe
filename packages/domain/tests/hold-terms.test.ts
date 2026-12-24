import { describe, expect, it } from 'vitest';
import { holdDays, holdSteps, minimumHoldVnd, nextHoldPaymentVnd } from '../src/index.js';

describe('the days a deposit buys', () => {
  it.each([
    [0, 0],
    [199_999, 0],
    [200_000, 10],
    [399_999, 10],
    [400_000, 15],
    [499_999, 15],
    [500_000, 25],
    [599_999, 25],
    [600_000, 30],
    [699_999, 30],
    [700_000, 45],
    [999_999, 45],
    [1_000_000, 0],
  ])('%i of 1,000,000 VND: %i days', (paidVnd, days) => {
    expect(holdDays(1_000_000, paidVnd)).toBe(days);
  });

  it('never rounds the share up, also for amounts that are no round number', () => {
    expect(holdDays(999_999, 199_999)).toBe(0);
    expect(holdDays(999_999, 200_000)).toBe(10);
    expect(holdDays(2_147_483_647, 429_496_729)).toBe(0);
    expect(holdDays(2_147_483_647, 429_496_730)).toBe(10);
  });

  it.each([
    [0, 0],
    [100, 101],
    [100, -1],
    [100.5, 20],
  ])('refuses %d with %d paid', (totalVnd, paidVnd) => {
    expect(() => holdDays(totalVnd, paidVnd)).toThrow(RangeError);
  });
});

it('asks for a fifth, rounded up', () => {
  expect([1, 5, 6, 999_999, 1_000_000, 2_147_483_647].map(minimumHoldVnd)).toEqual([
    1, 1, 2, 200_000, 200_000, 429_496_730,
  ]);
});

describe('what a larger deposit buys', () => {
  it('names the smallest amount of each step', () => {
    expect(holdSteps(999_999)).toEqual([
      { fromPercent: 20, days: 10, depositVnd: 200_000 },
      { fromPercent: 40, days: 15, depositVnd: 400_000 },
      { fromPercent: 50, days: 25, depositVnd: 500_000 },
      { fromPercent: 60, days: 30, depositVnd: 600_000 },
      { fromPercent: 70, days: 45, depositVnd: 700_000 },
    ]);
    for (const { depositVnd, days } of holdSteps(999_999)) {
      expect(holdDays(999_999, depositVnd)).toBe(days);
      expect(holdDays(999_999, depositVnd - 1)).toBeLessThan(days);
    }
  });

  it.each([
    [0, 200_000],
    [150_000, 50_000],
    [200_000, 200_000],
    [700_000, 300_000],
    [999_999, 1],
  ])('with %i of 1,000,000 VND paid the next step costs %i', (paidVnd, nextVnd) => {
    expect(nextHoldPaymentVnd(1_000_000, paidVnd)).toBe(nextVnd);
  });
});
