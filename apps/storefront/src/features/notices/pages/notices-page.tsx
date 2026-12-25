import { RestockList } from '@/features/saved/components/restock-list';
import type { Locale } from '@/i18n/config';
import { PageTexts } from '@/i18n/page-texts';
import { NoticeList } from '../components/notice-list';
import { NoticePreferences } from '../components/notice-preferences';

export const NoticesPage = ({ locale }: { readonly locale: Locale }) => (
  <PageTexts
    locale={locale}
    namespaces={[
      ...(['account', 'cancellation', 'common', 'customerTools', 'notices', 'refundRequest'] as const),
      ...(['refusals', 'saved', 'supportResolution'] as const),
    ]}
  >
    <NoticeList
      aside={
        <>
          <RestockList />
          <NoticePreferences />
        </>
      }
    />
  </PageTexts>
);
