import { defineRouting } from 'next-intl/routing';
import { DEFAULT_LOCALE, LOCALES } from './config';

// No hreflang Link header: each page declares its own alternates (x-default -> /vi), preventing Google from picking
// an unprefixed URL as canonical.
export const routing = defineRouting({
  locales: LOCALES,
  defaultLocale: DEFAULT_LOCALE,
  localePrefix: 'always',
  localeDetection: false,
  alternateLinks: false,
});
