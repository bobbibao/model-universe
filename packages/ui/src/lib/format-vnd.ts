export const UI_LOCALES = ['vi', 'en'] as const;

export type UiLocale = (typeof UI_LOCALES)[number];

export interface ISplitVnd {
  readonly amount: string;
  readonly currency: string;
}

const toIntlLocale = (locale: UiLocale): string => (locale === 'en' ? 'en-GB' : 'vi-VN');

export const normalizeWholeVnd = (amountVnd: number): number => {
  if (!Number.isFinite(amountVnd)) {
    return 0;
  }
  const roundedVnd = Math.round(amountVnd);
  return roundedVnd === 0 ? 0 : roundedVnd;
};

export const formatVnd = (amountVnd: number, locale: UiLocale = 'vi'): string =>
  new Intl.NumberFormat(toIntlLocale(locale), {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 0,
  }).format(normalizeWholeVnd(amountVnd));

export const splitVnd = (formatted: string): ISplitVnd => {
  const trimmed = formatted.trim();
  const trailingMatch = /^(.*?)\s*(?:₫|VND|đ)$/u.exec(trimmed);
  if (trailingMatch) {
    return {
      amount: (trailingMatch[1] ?? '').trim(),
      currency: '₫',
    };
  }
  const leadingMatch = /^(?:([-+−])\s*)?(?:₫|VND|đ)\s*(.+)$/u.exec(trimmed);
  if (leadingMatch) {
    const sign = leadingMatch[1] ?? '';
    const digits = (leadingMatch[2] ?? '').trim();
    return {
      amount: `${sign}${digits}`,
      currency: '₫',
    };
  }
  return {
    amount: trimmed,
    currency: '',
  };
};

export const formatCompactVnd = (amountVnd: number, locale: UiLocale = 'vi'): string => {
  const normalizedVnd = normalizeWholeVnd(amountVnd);
  const intlLocale = toIntlLocale(locale);
  const formatWithUnit = (value: number, unit: string): string =>
    `${value.toLocaleString(intlLocale, { maximumFractionDigits: 1 })} ${unit}`;
  const absoluteVnd = Math.abs(normalizedVnd);
  if (absoluteVnd >= 1e9) {
    return formatWithUnit(normalizedVnd / 1e9, locale === 'vi' ? 'tỷ' : 'bn');
  }
  if (absoluteVnd >= 1e6) {
    return formatWithUnit(normalizedVnd / 1e6, locale === 'vi' ? 'tr' : 'm');
  }
  if (absoluteVnd >= 1e3) {
    return formatWithUnit(normalizedVnd / 1e3, 'k');
  }
  return `${normalizedVnd}`;
};

export const formatCompactCount = (count: number, locale: UiLocale = 'vi'): string => {
  if (!Number.isFinite(count)) {
    return '0';
  }
  const normalizedCount = Math.trunc(count);
  if (Math.abs(normalizedCount) < 1000) {
    return String(normalizedCount === 0 ? 0 : normalizedCount);
  }
  const sign = normalizedCount < 0 ? '-' : '';
  const compactValue = Math.floor(Math.abs(normalizedCount) / 100) / 10;
  return `${sign}${compactValue.toLocaleString(toIntlLocale(locale))}k`;
};

export const parseVndInput = (raw: string): number | null => {
  const digits = raw.replace(/\D+/g, '');
  if (digits.length === 0) {
    return null;
  }
  const parsed = BigInt(digits);
  if (parsed >= BigInt(Number.MAX_SAFE_INTEGER)) {
    return Number.MAX_SAFE_INTEGER;
  }
  return Number(parsed);
};
