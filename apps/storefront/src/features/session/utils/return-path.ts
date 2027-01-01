import { LOCALES } from '@/i18n/config';

const LOCALE_PREFIX = new RegExp(`^/(?:${LOCALES.join('|')})(?=/|$|\\?)`);

/** Only a page of this site: the address may come from a link somebody sent. */
export const safeReturnPath = (path: string | undefined): string | undefined =>
  // Browsers drop control characters and read a backslash as a slash, so both could lead to another site.
  path && /^\/(?!\/)[^\\\p{Cc}]*$/u.test(path) ? path : undefined;

/** The links of the app add the language themselves. */
export const withoutLocale = (path: string): string => {
  const rest = path.replace(LOCALE_PREFIX, '');
  return rest.startsWith('/') ? rest : `/${rest}`;
};

export const signInPath = (returnPath: string): string =>
  `/auth/signin?${new URLSearchParams({ redirect: returnPath }).toString()}`;
