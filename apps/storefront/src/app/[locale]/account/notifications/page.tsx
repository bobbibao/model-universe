import { notFound } from 'next/navigation';
import { AccountPageView } from '@/features/account/components/account-page-view';
import { NoticeListIsland } from '@/features/notices/islands/notice-list.island';
import { NoticePreferencesIsland } from '@/features/notices/islands/notice-preferences.island';
import { RestockListIsland } from '@/features/saved/islands/restock-list.island';
import { isLocale } from '@/i18n/config';
import { localizedPrivateMetadata } from '@/seo/metadata';

interface ILocalePageProps {
  readonly params: Promise<{ readonly locale: string }>;
}

export const generateMetadata = localizedPrivateMetadata('notices');

export default async function NoticesPage({ params }: ILocalePageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();

  return (
    <AccountPageView locale={locale} namespaces={['notices']}>
      <NoticeListIsland />
      <RestockListIsland />
      <NoticePreferencesIsland />
    </AccountPageView>
  );
}
