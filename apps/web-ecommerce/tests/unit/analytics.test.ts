import { bucketKeys, changePercent, granularityOf, sharePercent } from '@/shared/analytics';

describe('analytics helpers', () => {
  it('draws short periods per day and long ones per month', () => {
    expect(granularityOf(92)).toBe('day');
    expect(granularityOf(93)).toBe('month');
    expect(bucketKeys('2026-11-29', '2026-12-02', 'day')).toEqual([
      '2026-11-29',
      '2026-11-30',
      '2026-12-01',
      '2026-12-02',
    ]);
    expect(bucketKeys('2026-01-15', '2026-03-01', 'month')).toEqual(['2026-01', '2026-02', '2026-03']);
  });

  it('compares with the previous period only when it has a value', () => {
    expect(changePercent(150, 100)).toBe(50);
    expect(changePercent(50, 100)).toBe(-50);
    expect(changePercent(5, 0)).toBeNull();
    expect(changePercent(null, 10)).toBeNull();
  });

  it('rounds shares to one decimal and never divides by zero', () => {
    expect(sharePercent(1, 3)).toBe(33.3);
    expect(sharePercent(4, 0)).toBe(0);
  });
});
