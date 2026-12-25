import type { Locale } from './config';
import enMessages from './messages/en.json';
import viMessages from './messages/vi.json';

export type StorefrontMessages = typeof viMessages;

const MESSAGE_BUNDLES = {
  vi: viMessages,
  en: enMessages,
} as const satisfies Record<Locale, StorefrontMessages>;

export const getMessagesForLocale = (locale: Locale): StorefrontMessages => MESSAGE_BUNDLES[locale];

/** What client components read; the other texts stay on the server. */
const CLIENT_NAMESPACES = [
  'catalog',
  'commerceUX',
  'cookieConsent',
  'common',
  'crumbs',
  'customerTools',
  'errorPage',
  'notFound',
  'priceTag',
  'product',
  'productTile',
  'reviewReminder',
  'rewardCelebration',
  'saleSplash',
  'sales',
  'saved',
  'wishlistToast',
] as const;

type MessageNamespace = keyof StorefrontMessages;

/** `extra` are the namespaces of a page whose texts the other pages do not need. */
export const getClientMessages = (
  locale: Locale,
  extra: readonly MessageNamespace[] = [],
): Partial<StorefrontMessages> => {
  const messages = getMessagesForLocale(locale);
  return Object.fromEntries([...CLIENT_NAMESPACES, ...extra].map((namespace) => [namespace, messages[namespace]]));
};
