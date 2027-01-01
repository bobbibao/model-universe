import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { periodOf } from '#common/domain/period.js';
import { bucketsOf, granularityOf, segmentOf } from '#modules/operations/reporting/reports/statistics.js';
import { analytics } from './rules.js';

const day = fc.date({ min: new Date('2024-01-01'), max: new Date('2027-12-31'), noInvalidDate: true });
const period = fc.tuple(day, fc.integer({ min: 0, max: 365 })).map(([start, length]) => {
  const from = start.toISOString().slice(0, 10);
  const to = new Date(Date.parse(from) + length * 86_400_000).toISOString().slice(0, 10);
  return periodOf({ from, to });
});

describe('the points of a chart', () => {
  it('are those of the live shop', async () => {
    await fc.assert(
      fc.property(period, (chosen) => {
        const granularity = granularityOf(chosen);
        expect(granularity).toBe(analytics.granularityOf(chosen.days));
        expect(bucketsOf(chosen, granularity)).toEqual(analytics.bucketKeys(chosen.from, chosen.to, granularity));
      }),
    );
  });
});

describe('the segment of a customer', () => {
  it('is the one of the live shop', async () => {
    const agoDays = fc.integer({ min: 0, max: 400 });
    await fc.assert(
      fc.property(period, fc.option(fc.tuple(agoDays, agoDays)), fc.option(agoDays), (chosen, orders, seen) => {
        const before = (days: number) => new Date(chosen.endsAt.getTime() - days * 86_400_000);
        const firstOrderAt = orders && before(Math.max(...orders));
        const lastOrderAt = orders && before(Math.min(...orders));
        const lastSeenAt = seen === null ? null : before(seen);
        const todays = analytics.customerSegment(
          {
            orders: orders ? 2 : 0,
            firstOrderAt: firstOrderAt?.toISOString() ?? null,
            lastOrderAt: lastOrderAt?.toISOString() ?? null,
            lastSeenAt: lastSeenAt?.toISOString() ?? null,
          },
          chosen.startsAt,
          chosen.endsAt,
        );
        expect(segmentOf({ firstOrderAt, lastOrderAt, lastSeenAt }, chosen)).toBe(todays.replace('atRisk', 'at_risk'));
      }),
    );
  });
});
