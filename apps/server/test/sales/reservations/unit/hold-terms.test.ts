import { describe, expect, it } from 'vitest';
import { DAY_MS, holdDays, holdDeadline, minimumHoldVnd } from '#modules/sales/reservations/domain/hold-terms.js';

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

it('counts from the first day, with days of 24 hours and the extension on top', () => {
  const startedAt = new Date('2026-12-01T05:00:00Z');
  expect(holdDeadline(startedAt, 1_000_000, 200_000, 0)).toEqual(new Date(+startedAt + 10 * DAY_MS));
  expect(holdDeadline(startedAt, 1_000_000, 700_000, 3)).toEqual(new Date(+startedAt + 48 * DAY_MS));
  expect(() => holdDeadline(startedAt, 1_000_000, 1_000_000, 0)).toThrow(RangeError);
});
