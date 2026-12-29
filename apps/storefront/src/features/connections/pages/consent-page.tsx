import { AccountPageView } from '@/features/account/components/account-page-view';
import type { Locale } from '@/i18n/config';
import { ConnectionConsent } from '../components/connection-consent';

interface IConsentPageProps {
  readonly locale: Locale;
  readonly requestId: string;
}

export const ConsentPage = ({ locale, requestId }: IConsentPageProps) => (
  <AccountPageView locale={locale} namespaces={['connections']}>
    <div className="mu-wrap mu-section">
      <ConnectionConsent requestId={requestId} />
    </div>
  </AccountPageView>
);
