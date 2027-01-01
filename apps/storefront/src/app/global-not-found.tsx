import type { Metadata } from 'next';
import { getLocale, getTranslations } from 'next-intl/server';
import LocaleRootLayout from './[locale]/layout';
import NotFound from './[locale]/not-found';

export const generateMetadata = async (): Promise<Metadata> => {
  const t = await getTranslations('notFound');
  return {
    title: `${t('title')} | Model Universe`,
    description: t('text'),
    robots: { index: false, follow: false },
  };
};

/**
 * Every address the shop does not have: the shop's own page says so, in the language of the address. With `notFound()`
 * in a page the server sends an empty document, and a slow phone shows nothing until all of the code is there.
 */
export default async function GlobalNotFound() {
  return (
    <LocaleRootLayout params={Promise.resolve({ locale: await getLocale() })}>
      <NotFound />
    </LocaleRootLayout>
  );
}
