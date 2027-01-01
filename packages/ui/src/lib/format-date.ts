import type { UiLocale } from './format-vnd';

export const SHOP_TIME_ZONE = 'Asia/Ho_Chi_Minh';

export interface IFormatDateOptions {
  readonly locale?: UiLocale | undefined;
  readonly timeZone?: string | undefined;
}

export interface IVietnamClockParts {
  readonly hour: number;
  readonly minute: number;
  readonly second: number;
  readonly clock: string;
}

const toIntlDateLocale = (locale: UiLocale): string => (locale === 'en' ? 'en-GB' : 'vi-VN');

/** The formats in use: making one costs more than writing a hundred dates with it. */
const formats = new Map<string, Intl.DateTimeFormat>();
const formatOf = (locale: string, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat => {
  const key = `${locale} ${JSON.stringify(options)}`;
  const known = formats.get(key);
  if (known) return known;
  const made = new Intl.DateTimeFormat(locale, options);
  formats.set(key, made);
  return made;
};

const toValidDate = (value: Date | string | number): Date | null => {
  if (typeof value === 'string' && value.trim().length === 0) {
    return null;
  }
  if (typeof value === 'number' && !Number.isFinite(value)) {
    return null;
  }
  const parsed = value instanceof Date ? value : new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
};

export const formatDate = (value: Date | string | number, options?: IFormatDateOptions): string => {
  const date = toValidDate(value);
  if (!date) {
    return '';
  }
  const locale = options?.locale ?? 'vi';
  const timeZone = options?.timeZone ?? SHOP_TIME_ZONE;
  return formatOf(toIntlDateLocale(locale), {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone,
  }).format(date);
};

export const formatDateTime = (value: Date | string | number, options?: IFormatDateOptions): string => {
  const date = toValidDate(value);
  if (!date) {
    return '';
  }
  const locale = options?.locale ?? 'vi';
  const timeZone = options?.timeZone ?? SHOP_TIME_ZONE;
  return formatOf(toIntlDateLocale(locale), {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone,
  }).format(date);
};

export const formatIsoDateInTimeZone = (value: Date | string | number, timeZone: string = SHOP_TIME_ZONE): string => {
  const date = toValidDate(value);
  if (!date) {
    return '';
  }
  return formatOf('en-CA', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    timeZone,
  }).format(date);
};

export const formatMonthLabel = (month: string, locale: UiLocale = 'vi'): string => {
  const match = /^(\d{4})-(\d{1,2})$/.exec(month.trim());
  if (!match) {
    return month;
  }
  const yearText = match[1] ?? '';
  const monthNumber = Number(match[2]);
  if (monthNumber < 1 || monthNumber > 12) {
    return month;
  }
  if (locale === 'vi') {
    return `T${monthNumber}/${yearText}`;
  }
  return formatOf('en', {
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(Number(yearText), monthNumber - 1, 1)));
};

export const getVietnamClockParts = (date: Date = new Date()): IVietnamClockParts => {
  if (Number.isNaN(date.getTime())) {
    return { hour: 0, minute: 0, second: 0, clock: '00:00:00' };
  }
  const formattedParts = formatOf('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
    timeZone: SHOP_TIME_ZONE,
  }).formatToParts(date);

  let hourText = '00';
  let minuteText = '00';
  let secondText = '00';
  for (const part of formattedParts) {
    if (part.type === 'hour') {
      hourText = part.value;
    } else if (part.type === 'minute') {
      minuteText = part.value;
    } else if (part.type === 'second') {
      secondText = part.value;
    }
  }

  return {
    hour: Number(hourText),
    minute: Number(minuteText),
    second: Number(secondText),
    clock: `${hourText}:${minuteText}:${secondText}`,
  };
};
