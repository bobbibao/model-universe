import { dateValue, localInstant, parseDateValue } from '../../src/components/DateTimeInput/date-values';

describe('shared calendar values', () => {
  it('preserves local date and time values for native forms', () => {
    expect(dateValue(new Date(2024, 1, 29))).toBe('2024-02-29');
    expect(dateValue(new Date(2026, 9, 19, 20, 30), true)).toBe('2026-10-19T20:30');
    expect(dateValue(parseDateValue('2024-02-29')!)).toBe('2024-02-29');
  });
  it.each(['2025-02-29', '2026-13-01', '2026-10-32', '2026-10-19T25:30', '2026-10-19T20:60', '19/10/2026'])(
    'rejects impossible or ambiguous dates: %s',
    (value) => {
      expect(parseDateValue(value)).toBeUndefined();
    },
  );
});

describe('form dates sent as instants', () => {
  it('reads the date and time in the browser time zone and sends a full instant, never a bare clock time', () => {
    expect(localInstant('2026-12-18', '00:00')).toBe(new Date(2026, 11, 18, 0, 0).toISOString());
    expect(localInstant('2026-12-20', '23:59:59')).toBe(new Date(2026, 11, 20, 23, 59, 59).toISOString());
    expect(localInstant('2026-12-18', '09:30')).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.000Z$/);
  });

  it('gives the same day and time back however often it is shown and saved again', () => {
    const first = localInstant('2026-12-18', '00:00');
    let instant = first;
    for (let save = 0; save < 3; save++) {
      const shown = new Date(instant);
      const time = `${String(shown.getHours()).padStart(2, '0')}:${String(shown.getMinutes()).padStart(2, '0')}`;
      instant = localInstant(dateValue(shown), time);
    }
    expect(instant).toBe(first);
  });

  it('gives an empty value for an empty or impossible date', () => {
    expect(localInstant('', '00:00')).toBe('');
    expect(localInstant('2026-02-30', '00:00')).toBe('');
  });
});
