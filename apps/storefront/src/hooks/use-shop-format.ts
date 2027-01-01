import { formatDate, formatDateTime, formatVnd, type UiLocale } from '@mu/ui';
import { useLocale } from 'next-intl';
import { useMemo } from 'react';
import { isEnglish } from '@/i18n/config';

const THOUSAND = 1_000;
const MILLION = 1_000_000;

/** Short voucher amount without rounding: 45.500 ₫ -> `45,5K`, 1.250.000 ₫ -> `1,25TR` (`1.25M` in English). */
export const shortAmount = (amountVnd: number, locale: UiLocale): string => {
  const intl = locale === 'en' ? 'en-GB' : 'vi-VN';
  if (Math.abs(amountVnd) >= MILLION) {
    const unit = locale === 'en' ? 'M' : 'TR';
    return `${(amountVnd / MILLION).toLocaleString(intl, { maximumFractionDigits: 6 })}${unit}`;
  }
  return `${(amountVnd / THOUSAND).toLocaleString(intl, { maximumFractionDigits: 3 })}K`;
};

export interface IShopFormat {
  readonly locale: UiLocale;
  readonly money: (amountVnd: number) => string;
  readonly shortMoney: (amountVnd: number) => string;
  readonly date: (at: string) => string;
  readonly time: (at: string) => string;
}

/** Amounts and times in the language of the page. */
export const useShopFormat = (): IShopFormat => {
  const locale: UiLocale = isEnglish(useLocale()) ? 'en' : 'vi';

  return useMemo(
    () => ({
      locale,
      money: (amountVnd) => formatVnd(amountVnd, locale),
      shortMoney: (amountVnd) => shortAmount(amountVnd, locale),
      date: (at) => formatDate(at, { locale }),
      time: (at) => formatDateTime(at, { locale }),
    }),
    [locale],
  );
};
