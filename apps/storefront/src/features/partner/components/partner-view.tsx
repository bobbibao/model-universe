import '@/features/services/service-guide.css';
import { ServiceGuestPanel } from '@/features/services/components/service-guest-panel';
import { ServiceHeader } from '@/features/services/components/service-header';
import { ServiceTerms } from '@/features/services/components/service-terms';
import type { Locale } from '@/i18n/config';
import { PageTexts } from '@/i18n/page-texts';
import { textsFor } from '@/i18n/texts';
import { PartnerWorkspaceIsland } from '../islands/partner-workspace.island';

/** The page where people apply to sell in the shop, and where sellers find their profile. */
export const PartnerView = ({ locale }: { readonly locale: Locale }) => {
  const t = textsFor(locale, 'partner');
  const tCommon = textsFor(locale, 'common');
  const tExperience = textsFor(locale, 'experience');
  const guest = (
    <ServiceGuestPanel
      service="partner"
      signInHref="/auth/signin?redirect=%2Fservices%2Fpartner"
      signInLabel={tCommon('signIn')}
    />
  );
  return (
    <PageTexts
      locale={locale}
      namespaces={['common', 'experience', 'partner', 'partnerBank', 'refusals', 'requests', 'serviceGuide']}
    >
      <section className="mu-wrap mu-section service-workspace">
        <ServiceHeader service="partner" title={t('title')} />
        <ServiceTerms title={tExperience('serviceTerms')}>
          <p>{t('intro')}</p>
        </ServiceTerms>
        <PartnerWorkspaceIsland guest={guest} />
      </section>
    </PageTexts>
  );
};
