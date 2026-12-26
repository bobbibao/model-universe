import { formatIsoDateInTimeZone } from '@mu/ui';

const DAY_MS = 86_400_000;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
export const MAX_PERIOD_DAYS = 366;

/** Whole days on the calendar of the shop, both included. */
export interface IPeriod {
  readonly from: string;
  readonly to: string;
}

const addDays = (day: string, days: number): string =>
  new Date(Date.parse(day) + days * DAY_MS).toISOString().slice(0, 'YYYY-MM-DD'.length);

export const thisMonth = (now = new Date()): IPeriod => {
  const today = formatIsoDateInTimeZone(now);
  return { from: `${today.slice(0, 'YYYY-MM-'.length)}01`, to: today };
};

export const lastDays = (days: number, now = new Date()): IPeriod => {
  const today = formatIsoDateInTimeZone(now);
  return { from: addDays(today, 1 - days), to: today };
};

export const yesterday = (now = new Date()): IPeriod => {
  const day = addDays(formatIsoDateInTimeZone(now), -1);
  return { from: day, to: day };
};

export const lastMonth = (now = new Date()): IPeriod => {
  const to = addDays(thisMonth(now).from, -1);
  return { from: `${to.slice(0, 'YYYY-MM-'.length)}01`, to };
};

export const thisYear = (now = new Date()): IPeriod => {
  const today = formatIsoDateInTimeZone(now);
  return { from: `${today.slice(0, 'YYYY-'.length)}01-01`, to: today };
};

export const isPeriod = ({ from, to }: IPeriod): boolean => {
  if (!DAY.test(from) || !DAY.test(to)) return false;
  const days = (Date.parse(to) - Date.parse(from)) / DAY_MS + 1;
  return days >= 1 && days <= MAX_PERIOD_DAYS;
};

/** The period of an address; this month until today when it names none that holds. */
export const readPeriod = (search: URLSearchParams, now = new Date()): IPeriod => {
  const period = { from: search.get('from') ?? '', to: search.get('to') ?? '' };
  return isPeriod(period) ? period : thisMonth(now);
};
