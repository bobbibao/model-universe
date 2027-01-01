import { Suspense } from 'react';
import '@/features/services/styles/service-guide.css';
import { ServiceGuestPanel } from '@/features/services/components/service-guest-panel';
import { ServiceHeader } from '@/features/services/components/service-header';
import { ServiceTerms } from '@/features/services/components/service-terms';
import type { Locale } from '@/i18n/config';
import { Link } from '@/i18n/navigation';
import { PageTexts } from '@/i18n/page-texts';
import { textsFor } from '@/i18n/texts';
import { HoldWorkspace } from '../components/hold-workspace';

/** The page where customers follow and pay for what the shop keeps for them. */
export const HoldsPage = ({ locale }: { readonly locale: Locale }) => {
  const t = textsFor(locale, 'reservation');
  const tExperience = textsFor(locale, 'experience');
  const guest = (
    <ServiceGuestPanel service="reserve" signInHref="/auth/signin?redirect=/reservations" signInLabel={t('signIn')} />
  );
  return (
    <PageTexts
      locale={locale}
      namespaces={[
        'experience',
        'fulfillment',
        'meeting',
        'refundRequest',
        'refusals',
        'requests',
        'reservation',
        'serviceGuide',
      ]}
    >
      <section className="mu-wrap service-workspace py-10">
        <ServiceHeader service="reserve" title={t('title')} />
        <div className="hold-discovery-panel">
          <div>
            <strong>{t('startTitle')}</strong>
            <p>{t('startHint')}</p>
          </div>
          <Link className="mu-button" href="/cua-hang">
            {t('startAction')} →
          </Link>
        </div>
        <ServiceTerms title={tExperience('serviceTerms')}>
          <p>{t('intro')}</p>
          <p>{t('rules')}</p>
          <p>{t('moneyNotice')}</p>
        </ServiceTerms>
        <Suspense fallback={guest}>
          <HoldWorkspace guest={guest} />
        </Suspense>
      </section>
    </PageTexts>
  );
};
