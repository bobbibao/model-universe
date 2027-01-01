import { expect, it } from 'vitest';
import { asOfToday, readSample } from '../src/sample-sql.ts';

const SQL = `-- Saved at 2026-12-26T18:49:15.004Z
INSERT INTO orders."order" (id, note, created_at) VALUES
	(1, 'Giao ngày 2026-12-30', '2026-12-26 12:30:00+00');
INSERT INTO market.market_event (key, starts_on) VALUES
	('tet', '2026-02-10');
INSERT INTO market.market_trend_point (date) VALUES
	('2026-12-25');
`;

it('moves the sample shop to today, but no holiday and no text', () => {
  const later = asOfToday(SQL, new Date('2027-01-05T20:00:00Z'));
  expect(later).toContain(`(1, 'Giao ngày 2026-12-30', '2027-01-05 12:30:00+00')`);
  expect(later).toContain(`('tet', '2026-02-10')`);
  expect(later).toContain(`('2027-01-04')`);
});

it('leaves it as it is until a whole day has gone, or its last order would be in the future', () => {
  expect(asOfToday(SQL, new Date('2026-12-27T18:00:00Z'))).toBe(SQL);
});

it('holds nobody who could be real', () => {
  const addresses = new Set(readSample().match(/[\w.+-]+@[\w.-]+/g));
  expect([...addresses].filter((address) => !/@([\w-]+\.)?example(\.com)?$/.test(address))).toEqual([]);
  expect(readSample()).not.toMatch(/eyJ[\w-]{10}|-----BEGIN/);
});
