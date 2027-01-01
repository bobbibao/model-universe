import * as fc from 'fast-check';
import { expect, it } from 'vitest';
import { FULL_SHARE_BPS, splitProfit } from '../src/index.js';

it.each([
  [5_000_000, 7_000, 3_500_000, 1_500_000],
  [6_000_000, 5_000, 3_000_000, 3_000_000],
  [5_000_000, FULL_SHARE_BPS, 5_000_000, 0],
  [5_000_000, 0, 0, 5_000_000],
  [1, 5_000, 1, 0],
  [100_000_000_000, 3_333, 33_330_000_000, 66_670_000_000],
])('%d at %d bps is %d for the business and %d for the owner', (eligibleVnd, bps, reinvestVnd, withdrawVnd) => {
  expect(splitProfit(eligibleVnd, bps)).toEqual({ reinvestVnd, withdrawVnd });
});

it('never loses or adds a dong', async () => {
  await fc.assert(
    fc.property(
      fc.integer({ min: 1, max: 100_000_000_000 }),
      fc.integer({ min: 0, max: FULL_SHARE_BPS }),
      (eligibleVnd, bps) => {
        const { reinvestVnd, withdrawVnd } = splitProfit(eligibleVnd, bps);
        expect(reinvestVnd + withdrawVnd).toBe(eligibleVnd);
        expect(Math.min(reinvestVnd, withdrawVnd)).toBeGreaterThanOrEqual(0);
      },
    ),
  );
});
