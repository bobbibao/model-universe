import { Suspense } from 'react';
import '@/components/faq/faq.css';
import '@/features/services/components/service-guide.css';
import { ServiceGuestPanel } from '@/features/services/components/service-guest-panel';
import { ServiceHeader } from '@/features/services/components/service-header';
import { ServiceQuestions } from '@/features/services/components/service-questions';
import type { IServiceQuestion } from '@/features/services/utils/data';
import type { Locale } from '@/i18n/config';
import { PageTexts } from '@/i18n/page-texts';
import { textsFor } from '@/i18n/texts';
import { BuybackWorkspace } from '../components/buyback-workspace';

export interface IBuybackPageProps {
  readonly locale: Locale;
  readonly service: 'sell' | 'trade';
  readonly faqTitle: string;
  readonly questions: readonly IServiceQuestion[];
}

/** The page where customers sell or trade their models. */
export const BuybackPage = ({ locale, service, faqTitle, questions }: IBuybackPageProps) => {
  const t = textsFor(locale, 'buyback');
  const guest = (
    <ServiceGuestPanel
      service={service}
      signInHref={`/auth/signin?redirect=/services/${service}`}
      signInLabel={t('signIn')}
    />
  );
  return (
    <PageTexts
      locale={locale}
      namespaces={[
        ...(['buyback', 'buybackTrade', 'buybackV2', 'conditionPicker', 'experience', 'itemCondition'] as const),
        ...(['mediaGallery', 'refusals', 'requests', 'serviceBasket', 'serviceForm', 'serviceGuide'] as const),
        ...(['serviceHistory', 'serviceProgress'] as const),
      ]}
    >
      <section className="service-workspace mu-wrap py-12">
        <ServiceHeader service={service} title={t(service === 'trade' ? 'tradeTitle' : 'title')} />
        <Suspense fallback={guest}>
          <BuybackWorkspace service={service} guest={guest} />
        </Suspense>
      </section>
      <ServiceQuestions title={faqTitle} items={questions} />
    </PageTexts>
  );
};
