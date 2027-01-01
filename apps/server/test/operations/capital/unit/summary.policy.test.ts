import { describe, expect, it } from 'vitest';
import { eligibleProfitVnd, unallocatedVnd } from '#modules/operations/capital/policies/profit.policy.js';
import { type ICapitalFacts, splitDays, summarizeDays } from '#modules/operations/capital/policies/summary.policy.js';

const NOTHING: ICapitalFacts = { entries: [], spending: [], weeks: [], allocations: [], payouts: [] };

describe('the parts of a period', () => {
  it('are weeks from Monday, cut at both ends, also over a new year', () => {
    expect(splitDays({ from: '2026-12-26', to: '2027-01-05' }, 'week')).toEqual([
      { from: '2026-12-26', to: '2026-12-27' },
      { from: '2026-12-28', to: '2027-01-03' },
      { from: '2027-01-04', to: '2027-01-05' },
    ]);
  });

  it('are months with their own last day', () => {
    expect(splitDays({ from: '2028-01-31', to: '2028-03-01' }, 'month')).toEqual([
      { from: '2028-01-31', to: '2028-01-31' },
      { from: '2028-02-01', to: '2028-02-29' },
      { from: '2028-03-01', to: '2028-03-01' },
    ]);
  });
});

describe('the profit that can be divided', () => {
  it.each([
    [5, 5, 5],
    [6, 4, 4],
    [5, 12, 5],
    [5, -1, 0],
    [-2, 3, 0],
    [0, 3, 0],
  ])('of a week that earned %d, with %d left of all weeks, is %d', (net, left, eligible) => {
    expect(eligibleProfitVnd(net, left)).toBe(eligible);
  });

  it('is never more than all weeks have, whatever the order they are divided in', () => {
    const weeks = [{ netProfitVnd: 5 }, { netProfitVnd: -2 }, { netProfitVnd: 4 }];
    const third = eligibleProfitVnd(4, unallocatedVnd(weeks, []));
    const first = eligibleProfitVnd(5, unallocatedVnd(weeks, [{ eligibleVnd: third }]));
    expect([third, first]).toEqual([4, 3]);
  });
});

describe('finished weeks nobody closed', () => {
  const missing = (facts: Partial<ICapitalFacts>, from: string, to: string, today = '2026-09-30') =>
    summarizeDays({ ...NOTHING, ...facts }, { from, to }, today).missingWeeks;
  const weeks = [{ weekStart: '2026-08-17', netProfitVnd: 1 }];

  it('are counted from the first week the book knows', () => {
    expect(missing({}, '2026-08-01', '2026-08-31')).toBe(0);
    expect(missing({ weeks }, '2026-08-01', '2026-08-31')).toBe(2);
    const entries = [{ kind: 'OPENING', day: '2026-08-12', amountVnd: 1 }] as const;
    expect(missing({ weeks, entries }, '2026-08-01', '2026-08-31')).toBe(3);
  });

  it('do not count the week that goes on', () => {
    expect(missing({ weeks }, '2026-08-17', '2026-09-06', '2026-09-06')).toBe(1);
    expect(missing({ weeks }, '2026-08-17', '2026-09-06', '2026-09-07')).toBe(2);
  });
});
