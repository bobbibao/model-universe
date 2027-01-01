import { SHOP_TIME_ZONE } from '@mu/ui';
import { isEnglish } from '@/i18n/config';

/** 5/1/2027, without zeros in front. */
export const reviewDay = (at: string, locale: string): string =>
  new Date(at).toLocaleDateString(isEnglish(locale) ? 'en-GB' : 'vi-VN', {
    ...{ day: 'numeric', month: 'numeric', year: 'numeric', timeZone: SHOP_TIME_ZONE },
  });
