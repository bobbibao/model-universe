export const LOCALES = ['vi', 'en'] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = 'vi';

export const isLocale = (value: string): value is Locale => (LOCALES as readonly string[]).includes(value);

export const isEnglish = (locale: string): boolean => locale === 'en';

export const localizePath = (locale: Locale, path: string): string => {
  if (path === '/' || path === '') return `/${locale}`;
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return `/${locale}${normalized}`;
};
