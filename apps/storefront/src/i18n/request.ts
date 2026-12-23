import { SHOP_TIME_ZONE } from '@mu/ui';
import { getRequestConfig } from 'next-intl/server';
import { DEFAULT_LOCALE, isLocale, type Locale } from './config';
import enMessages from './messages/en.json';
import viMessages from './messages/vi.json';

const MESSAGE_BUNDLES = {
  vi: viMessages,
  en: enMessages,
} as const satisfies Record<Locale, typeof viMessages>;

export type StorefrontMessages = typeof viMessages;

export const getMessagesForLocale = (locale: Locale): StorefrontMessages => MESSAGE_BUNDLES[locale];

export default getRequestConfig(({ locale: explicitLocale }) => {
  const locale: Locale = explicitLocale && isLocale(explicitLocale) ? explicitLocale : DEFAULT_LOCALE;
  return {
    locale,
    messages: MESSAGE_BUNDLES[locale],
    timeZone: SHOP_TIME_ZONE,
  };
});
