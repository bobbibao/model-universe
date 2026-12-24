import { expect, it } from 'vitest';
import { DAY_MS, holdDeadline } from '#modules/sales/reservations/domain/hold-terms.js';

it('counts from the first day, with days of 24 hours and the extension on top', () => {
  const startedAt = new Date('2026-12-01T05:00:00Z');
  expect(holdDeadline(startedAt, 1_000_000, 200_000, 0)).toEqual(new Date(+startedAt + 10 * DAY_MS));
  expect(holdDeadline(startedAt, 1_000_000, 700_000, 3)).toEqual(new Date(+startedAt + 48 * DAY_MS));
  expect(() => holdDeadline(startedAt, 1_000_000, 1_000_000, 0)).toThrow(RangeError);
});
