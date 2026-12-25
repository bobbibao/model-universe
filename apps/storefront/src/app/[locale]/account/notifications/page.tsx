import { notFound } from 'next/navigation';
import { NoticeListIsland } from '@/features/notices/islands/notice-list.island';
import { NoticePreferencesIsland } from '@/features/notices/islands/notice-preferences.island';
import { UnreadNoticesProvider } from '@/features/notices/islands/unread-notices.island';
import { RestockListIsland } from '@/features/saved/islands/restock-list.island';
import { isLocale } from '@/i18n/config';
import { PageTexts } from '@/i18n/page-texts';
import { localizedPrivateMetadata } from '@/seo/metadata';

interface ILocalePageProps {
  readonly params: Promise<{ readonly locale: string }>;
}

export const generateMetadata = localizedPrivateMetadata('notices');

export default async function NoticesPage({ params }: ILocalePageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();

  return (
    <PageTexts
      locale={locale}
      namespaces={[
        ...(['account', 'cancellation', 'common', 'customerTools', 'notices', 'refundRequest'] as const),
        ...(['refusals', 'saved', 'supportResolution'] as const),
      ]}
    >
      <UnreadNoticesProvider>
        <NoticeListIsland
          aside={
            <>
              <RestockListIsland />
              <NoticePreferencesIsland />
            </>
          }
        />
      </UnreadNoticesProvider>
    </PageTexts>
  );
}
