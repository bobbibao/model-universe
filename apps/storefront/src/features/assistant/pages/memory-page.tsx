import { AccountPageView } from '@/features/account/components/account-page-view';
import type { Locale } from '@/i18n/config';
import { CustomerMemory } from '../components/customer-memory';

/** What the assistant remembers about a customer. */
export const MemoryPage = ({ locale }: { readonly locale: Locale }) => (
  <AccountPageView locale={locale} namespaces={['assistantMemory']}>
    <div className="mu-wrap mu-section">
      <CustomerMemory />
    </div>
  </AccountPageView>
);
