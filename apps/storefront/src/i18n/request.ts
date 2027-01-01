import { SHOP_TIME_ZONE } from '@mu/ui';
import { getRequestConfig } from 'next-intl/server';
import { headers } from 'next/headers';
import { locale as rootLocale } from 'next/root-params';
import { DEFAULT_LOCALE, isLocale, type Locale } from './config';
import { getMessagesForLocale } from './messages';

const localeOfAddress = async (): Promise<string | null> => {
  const locale: unknown = await rootLocale();
  // The 404 page of the whole shop lies in no `[locale]`, but `proxy.ts` read the address.
  return typeof locale === 'string' ? locale : (await headers()).get('X-NEXT-INTL-LOCALE');
};

/** What a component on the server reads: `useTranslations` and the addresses of `Link` follow the page. */
export default getRequestConfig(async ({ locale: explicitLocale }) => {
  const asked = explicitLocale ?? (await localeOfAddress());
  const locale: Locale = asked && isLocale(asked) ? asked : DEFAULT_LOCALE;
  return {
    locale,
    messages: getMessagesForLocale(locale),
    timeZone: SHOP_TIME_ZONE,
  };
});
