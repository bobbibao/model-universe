import { readFileSync } from 'node:fs';
import path from 'node:path';

export const SAMPLE_FILE = path.join(import.meta.dirname, '../sample/shop.sql');

const DAY_MS = 86_400_000;
const SAVED_AT = /^-- Saved at (\S+)$/m;
const HOLIDAYS = 'market.market_event';
/** A whole value: a day, or a moment as PostgreSQL writes it in UTC. A date inside a sentence stays. */
const DATE = /'(\d{4}-\d\d-\d\d)(?=(?: \d\d:\d\d:\d\d(?:\.\d+)?\+00)?')/g;

/**
 * The sample shop as if it had been saved today: its last orders are always from the last days, and its sale of next
 * month is still to come. Holidays are on their real days.
 */
export const asOfToday = (sql: string, now = new Date()): string => {
  const savedAt = SAVED_AT.exec(sql)?.[1] ?? '';
  const days = Math.floor((now.getTime() - Date.parse(savedAt)) / DAY_MS);
  if (Number.isNaN(days)) throw new Error('The sample shop does not say when it was saved.');
  const later = (_: string, day: string) => `'${new Date(Date.parse(day) + days * DAY_MS).toISOString().slice(0, 10)}`;
  return sql
    .split(/^(?=INSERT INTO )/m)
    .map((statement) => (statement.startsWith(`INSERT INTO ${HOLIDAYS} `) ? statement : statement.replace(DATE, later)))
    .join('');
};

export const readSample = (): string => asOfToday(readFileSync(SAMPLE_FILE, 'utf8'));

// `node sample-sql.ts` prints it, for `psql`.
if (import.meta.main) process.stdout.write(readSample());
