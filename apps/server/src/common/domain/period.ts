import { addDays, businessDay, businessTime } from './business-day.js';
import { InvalidRequestError } from './errors.js';

const MAX_DAYS = 366;
const DAY_MS = 86_400_000;

/** Whole days of the shop's calendar, the first and the last included. */
export interface IPeriod {
  readonly from: string;
  readonly to: string;
  readonly days: number;
  readonly startsAt: Date;
  /** The first moment after it. */
  readonly endsAt: Date;
}

/** What is left out: from the first of the month until today. */
export const periodOf = (
  { from, to }: { readonly from?: string | undefined; readonly to?: string | undefined },
  now = new Date(),
): IPeriod => {
  const last = to ?? businessDay(now);
  const first = from ?? `${last.slice(0, 'YYYY-MM-'.length)}01`;
  const days = (Date.parse(last) - Date.parse(first)) / DAY_MS + 1;
  if (days < 1 || days > MAX_DAYS)
    throw new InvalidRequestError(`Choose a period of 1 to ${MAX_DAYS} days.`, { reason: 'INVALID_PERIOD' });
  return { from: first, to: last, days, startsAt: businessTime(first), endsAt: businessTime(addDays(last, 1)) };
};
