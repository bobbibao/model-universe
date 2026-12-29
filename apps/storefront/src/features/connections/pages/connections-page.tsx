import { AccountPageView } from '@/features/account/components/account-page-view';
import type { Locale } from '@/i18n/config';
import { ConnectionList } from '../components/connection-list';

export const ConnectionsPage = ({ locale }: { readonly locale: Locale }) => (
  <AccountPageView locale={locale} namespaces={['connections']}>
    <div className="mu-wrap mu-section">
      <ConnectionList />
    </div>
  </AccountPageView>
);
