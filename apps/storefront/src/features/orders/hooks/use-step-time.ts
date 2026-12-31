import { SHOP_TIME_ZONE } from '@mu/ui';
import { useLocale } from 'next-intl';
import { useMemo } from 'react';

const HOUR = { hour: '2-digit', minute: '2-digit' } as const;
const DAY = { day: '2-digit', month: '2-digit' } as const;

/** The time of a step without its year, on the clock of the shop. */
export const useStepTime = () => {
  const language = useLocale() === 'en' ? 'en-GB' : 'vi-VN';
  return useMemo(() => {
    const format = (options: Intl.DateTimeFormatOptions) => (at: string) =>
      new Date(at).toLocaleString(language, { ...options, timeZone: SHOP_TIME_ZONE });
    return { moment: format({ ...HOUR, ...DAY }), hour: format(HOUR), day: format(DAY) };
  }, [language]);
};
