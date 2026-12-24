import { SHOP_TIME_ZONE } from '@mu/ui';
import { getRequestConfig } from 'next-intl/server';
import { DEFAULT_LOCALE, isLocale, type Locale } from './config';
import { getMessagesForLocale } from './messages';

export default getRequestConfig(({ locale: explicitLocale }) => {
  const locale: Locale = explicitLocale && isLocale(explicitLocale) ? explicitLocale : DEFAULT_LOCALE;
  return {
    locale,
    messages: getMessagesForLocale(locale),
    timeZone: SHOP_TIME_ZONE,
  };
});
