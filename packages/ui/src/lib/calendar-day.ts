import type { UiLocale } from './format-vnd';

/** Days are `YYYY-MM-DD` and months `YYYY-MM`, counted in UTC, so that no clock moves them. */
const DAY_MS = 86_400_000;
const DAYS_IN_WEEK = 7;
const MONTHS_IN_YEAR = 12;
const DAY_LENGTH = 'YYYY-MM-DD'.length;
const MONTH_LENGTH = 'YYYY-MM'.length;
/** A Monday. */
const SOME_MONDAY = '2026-01-05';

const TYPED_PATTERN = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})(?:[\sT]+(\d{1,2}):(\d{2}))?$/;
const VALUE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?$/;

/** A day of the calendar, or a day with a time, that exists: no 31 February and no 25 o'clock. */
export const isCalendarValue = (value: string): boolean => {
  const [, year, month, day, hour = '00', minute = '00'] = VALUE_PATTERN.exec(value) ?? [];
  if (year === undefined) return false;
  const written = `${year}-${month}-${day}T${hour}:${minute}`;
  const date = new Date(`${written}:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(written);
};

/** `25/12/2026` or `25/12/2026 14:35`, as people here write it. What is no date stays as it is. */
export const shownCalendarValue = (value: string): string => {
  const [, year, month, day, hour, minute] = VALUE_PATTERN.exec(value) ?? [];
  if (year === undefined || !isCalendarValue(value)) return value;
  return `${day}/${month}/${year}${hour === undefined ? '' : ` ${hour}:${minute}`}`;
};

/** The value behind a typed text. What is no date yet stays as it is, so that the form can refuse it. */
export const typedCalendarValue = (text: string, hasTime: boolean): string => {
  const [, day = '', month = '', year = '', hour, minute] = TYPED_PATTERN.exec(text.trim()) ?? [];
  if (year === '' || (hour === undefined) === hasTime) return text;
  const date = `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
  const value = hour === undefined ? date : `${date}T${hour.padStart(2, '0')}:${minute}`;
  return isCalendarValue(value) ? value : text;
};

export const addCalendarDays = (day: string, count: number): string =>
  new Date(Date.parse(day) + count * DAY_MS).toISOString().slice(0, DAY_LENGTH);

/** How many days from one to the other, both counted. */
export const countCalendarDays = (from: string, to: string): number => (Date.parse(to) - Date.parse(from)) / DAY_MS + 1;

export const calendarMonthOf = (day: string): string => day.slice(0, MONTH_LENGTH);

export const addCalendarMonths = (month: string, count: number): string => {
  const [year = 0, number = 1] = month.split('-').map(Number);
  return new Date(Date.UTC(year, number - 1 + count, 1)).toISOString().slice(0, MONTH_LENGTH);
};

/** Monday is 0. */
export const calendarWeekdayOf = (day: string): number =>
  (new Date(Date.parse(day)).getUTCDay() + DAYS_IN_WEEK - 1) % DAYS_IN_WEEK;

export const daysOfCalendarMonth = (month: string): readonly string[] => {
  const first = `${month}-01`;
  const length = countCalendarDays(first, `${addCalendarMonths(month, 1)}-01`) - 1;
  return Array.from({ length }, (_, index) => addCalendarDays(first, index));
};

const write = (day: string, locale: UiLocale, options: Intl.DateTimeFormatOptions): string =>
  new Intl.DateTimeFormat(locale === 'en' ? 'en-GB' : 'vi-VN', { ...options, timeZone: 'UTC' }).format(Date.parse(day));

export const calendarDayName = (day: string, locale: UiLocale): string => write(day, locale, { dateStyle: 'full' });

export const calendarMonthName = (month: string, locale: UiLocale): string =>
  locale === 'vi'
    ? `Tháng ${Number(month.slice(-2))}, ${month.slice(0, -3)}`
    : write(`${month}-01`, locale, { month: 'long', year: 'numeric' });

export const calendarWeekdayNames = (locale: UiLocale): readonly string[] =>
  locale === 'vi'
    ? ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN']
    : Array.from({ length: DAYS_IN_WEEK }, (_, index) =>
        write(addCalendarDays(SOME_MONDAY, index), locale, { weekday: 'short' }),
      );

export const calendarMonthsOfYear = (
  year: string,
  locale: UiLocale,
): readonly { readonly month: string; readonly name: string }[] =>
  Array.from({ length: MONTHS_IN_YEAR }, (_, index) => {
    const month = `${year}-${String(index + 1).padStart(2, '0')}`;
    return {
      month,
      name: locale === 'vi' ? `Tháng ${index + 1}` : write(`${month}-01`, locale, { month: 'long' }),
    };
  });
