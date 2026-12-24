import { notFound } from 'next/navigation';
import { AccountPageView } from '@/features/account/components/account-page-view';
import { RecommendationsIsland } from '@/features/recommendations/islands/recommendations.island';
import { SavedListIsland } from '@/features/saved/islands/saved-list.island';
import { isLocale } from '@/i18n/config';
import { localizedPrivateMetadata } from '@/seo/metadata';

interface ILocalePageProps {
  readonly params: Promise<{ readonly locale: string }>;
}

export const generateMetadata = localizedPrivateMetadata('saved');

export default async function WishlistPage({ params }: ILocalePageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();

  return (
    <AccountPageView locale={locale} namespaces={['recommendations', 'wishlist']}>
      <SavedListIsland locale={locale} />
      <RecommendationsIsland surface="wishlist" className="pt-12" />
    </AccountPageView>
  );
}
