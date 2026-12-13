import {
  bucketKeys,
  changePercent,
  customerSegment,
  daysBetween,
  granularityOf,
  median,
  sharePercent,
} from '@/shared/analytics';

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

  it('places each customer in one segment by their last order, else by their last visit', () => {
    const start = '2026-12-01T00:00:00+07:00';
    const end = '2026-12-31T23:59:59+07:00';
    const buyer = (first: string, last: string) => ({
      orders: 2,
      firstOrderAt: first,
      lastOrderAt: last,
      lastSeenAt: last,
    });
    expect(customerSegment(buyer('2026-12-05T10:00:00Z', '2026-12-20T10:00:00Z'), start, end)).toBe('new');
    expect(customerSegment(buyer('2026-06-01T10:00:00Z', '2026-11-01T10:00:00Z'), start, end)).toBe('active');
    expect(customerSegment(buyer('2026-03-01T10:00:00Z', '2026-08-01T10:00:00Z'), start, end)).toBe('atRisk');
    expect(customerSegment(buyer('2025-01-01T10:00:00Z', '2025-06-01T10:00:00Z'), start, end)).toBe('lapsed');
    const none = { orders: 0, firstOrderAt: null, lastOrderAt: null };
    expect(customerSegment({ ...none, lastSeenAt: '2026-12-15T10:00:00Z' }, start, end)).toBe('browsing');
    expect(customerSegment({ ...none, lastSeenAt: '2026-10-01T10:00:00Z' }, start, end)).toBe('dormant');
    expect(customerSegment({ ...none, lastSeenAt: null }, start, end)).toBe('dormant');
  });

  it('counts whole days and takes the middle value', () => {
    expect(daysBetween('2026-12-01T00:00:00Z', '2026-12-03T12:00:00Z')).toBe(2);
    expect(daysBetween('2026-12-03T00:00:00Z', '2026-12-01T00:00:00Z')).toBe(0);
    expect(median([])).toBeNull();
    expect(median([5, 1, 3])).toBe(3);
    expect(median([4, 1, 3, 2])).toBe(2.5);
  });
});
