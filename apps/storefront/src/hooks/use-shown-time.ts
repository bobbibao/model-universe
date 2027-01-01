import { SHOP_TIME_ZONE } from '@mu/ui';
import { useLocale } from 'next-intl';
import { useMemo } from 'react';

const SHOP_TIME = { timeZone: SHOP_TIME_ZONE } as const;

export interface IShownTime {
  /** `25/12/2026` */
  readonly date: (at: string | Date) => string;
  /** `08:05:00 25/12/2026` */
  readonly dateTime: (at: string | Date) => string;
  /** `08:05 25/12/26` */
  readonly short: (at: string | Date) => string;
  /** `08:05:00` */
  readonly clock: (at: string | Date) => string;
}

/** Times as the browser writes them in the language of the page, on the clock of the shop. */
export const useShownTime = (): IShownTime => {
  const language = useLocale() === 'en' ? 'en-GB' : 'vi-VN';
  return useMemo(
    () => ({
      date: (at) => new Date(at).toLocaleDateString(language, SHOP_TIME),
      dateTime: (at) => new Date(at).toLocaleString(language, SHOP_TIME),
      short: (at) => new Date(at).toLocaleString(language, { ...SHOP_TIME, dateStyle: 'short', timeStyle: 'short' }),
      clock: (at) => new Date(at).toLocaleTimeString(language, SHOP_TIME),
    }),
    [language],
  );
};
