import { notFound } from 'next/navigation';
import { SavedListIsland } from '@/features/saved/islands/saved-list.island';
import { isLocale } from '@/i18n/config';
import { PageTexts } from '@/i18n/page-texts';
import { localizedPrivateMetadata } from '@/seo/metadata';

interface ILocalePageProps {
  readonly params: Promise<{ readonly locale: string }>;
}

export const generateMetadata = localizedPrivateMetadata('saved');

export default async function WishlistPage({ params }: ILocalePageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();

  return (
    <PageTexts locale={locale} namespaces={['wishlist']}>
      <SavedListIsland />
    </PageTexts>
  );
}
