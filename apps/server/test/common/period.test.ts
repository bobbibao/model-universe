import { describe, expect, it } from 'vitest';
import { addDays, businessDay, businessTime } from '#common/domain/business-day.js';
import { periodOf } from '#common/domain/period.js';

describe('a day of the shop', () => {
  it('starts at midnight in Vietnam, whatever the clock of the server', () => {
    expect(businessDay(new Date('2026-10-31T16:59:59Z'))).toBe('2026-10-31');
    expect(businessDay(new Date('2026-10-31T17:00:00Z'))).toBe('2026-11-01');
    expect(businessTime('2026-11-01')).toEqual(new Date('2026-10-31T17:00:00Z'));
    expect(businessTime('2026-11-01', '12:00')).toEqual(new Date('2026-11-01T05:00:00Z'));
  });

  it('is counted over months and leap years', () => {
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDays('2027-01-01', -1)).toBe('2026-12-31');
  });
});

describe('periodOf', () => {
  it('has both days in it', () => {
    expect(periodOf({ from: '2026-10-01', to: '2026-10-31' })).toEqual({
      from: '2026-10-01',
      to: '2026-10-31',
      days: 31,
      startsAt: new Date('2026-09-30T17:00:00Z'),
      endsAt: new Date('2026-10-31T17:00:00Z'),
    });
  });

  it('is this month until today when nothing is given', () => {
    const now = new Date('2026-10-31T18:00:00Z');
    expect(periodOf({}, now)).toMatchObject({ from: '2026-11-01', to: '2026-11-01', days: 1 });
    expect(periodOf({ to: '2026-09-15' }, now)).toMatchObject({ from: '2026-09-01', to: '2026-09-15' });
  });

  it('has at most 366 days and does not end before it starts', () => {
    expect(periodOf({ from: '2028-01-01', to: '2028-12-31' }).days).toBe(366);
    expect(() => periodOf({ from: '2027-01-01', to: '2028-01-02' })).toThrow('1 to 366 days');
    expect(() => periodOf({ from: '2026-10-02', to: '2026-10-01' })).toThrow('1 to 366 days');
  });
});
