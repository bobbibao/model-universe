import { formatDate, formatDateTime, formatVnd, type UiLocale } from '@mu/ui';
import { useLocale } from 'next-intl';
import { useMemo } from 'react';
import { isEnglish } from '@/i18n/config';

export interface IShopFormat {
  readonly locale: UiLocale;
  readonly money: (amountVnd: number) => string;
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
      date: (at) => formatDate(at, { locale }),
      time: (at) => formatDateTime(at, { locale }),
    }),
    [locale],
  );
};
