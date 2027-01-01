import type { Locale } from './config';
import type { StorefrontMessages } from './messages';

const LOADERS = {
  vi: () => import('./messages/vi.json'),
  en: () => import('./messages/en.json'),
} as const satisfies Record<Locale, () => Promise<unknown>>;

/** All texts of a language, for a part that opens on any page: the browser loads them when it is opened. */
export const loadMessages = async (locale: Locale): Promise<StorefrontMessages> => (await LOADERS[locale]()).default;
