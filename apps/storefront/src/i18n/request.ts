import { SHOP_TIME_ZONE } from '@mu/ui';
import { getRequestConfig } from 'next-intl/server';
import { locale as rootLocale } from 'next/root-params';
import { DEFAULT_LOCALE, isLocale, type Locale } from './config';
import { getMessagesForLocale } from './messages';

/** What a component on the server reads: `useTranslations` and the addresses of `Link` follow the page. */
export default getRequestConfig(async ({ locale: explicitLocale }) => {
  const asked = explicitLocale ?? (await rootLocale());
  const locale: Locale = asked && isLocale(asked) ? asked : DEFAULT_LOCALE;
  return {
    locale,
    messages: getMessagesForLocale(locale),
    timeZone: SHOP_TIME_ZONE,
  };
});
