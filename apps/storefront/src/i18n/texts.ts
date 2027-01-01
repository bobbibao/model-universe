import { createTranslator, type NamespaceKeys, type NestedKeyOf } from 'next-intl';
import { DEFAULT_LOCALE, isLocale } from './config';
import { getMessagesForLocale, type StorefrontMessages } from './messages';

type Namespace = NamespaceKeys<StorefrontMessages, NestedKeyOf<StorefrontMessages>>;

/**
 * The texts of a namespace on the server, also where nothing is rendered: metadata, structured data, lists of links.
 * Client components use `useTranslations`, so that both languages stay out of their bundle.
 */
export const textsFor = <const Name extends Namespace>(locale: string, namespace: Name) => {
  const known = isLocale(locale) ? locale : DEFAULT_LOCALE;
  return createTranslator<StorefrontMessages, Name>({
    locale: known,
    messages: getMessagesForLocale(known),
    namespace,
    onError: (error) => {
      throw error;
    },
  });
};
