import { Suspense } from 'react';
import '@/components/faq/faq.css';
import '@/features/services/components/service-guide.css';
import { ServiceGuestPanel } from '@/features/services/components/service-guest-panel';
import { ServiceHeader } from '@/features/services/components/service-header';
import { ServiceQuestions } from '@/features/services/components/service-questions';
import { ServiceTerms } from '@/features/services/components/service-terms';
import type { IServiceQuestion } from '@/features/services/utils/data';
import type { Locale } from '@/i18n/config';
import { PageTexts } from '@/i18n/page-texts';
import { textsFor } from '@/i18n/texts';
import { PawnWorkspace } from '../components/pawn-workspace';

export interface IPawnPageProps {
  readonly locale: Locale;
  readonly faqTitle: string;
  readonly questions: readonly IServiceQuestion[];
}

/** The page where customers borrow money on their models. */
export const PawnPage = ({ locale, faqTitle, questions }: IPawnPageProps) => {
  const t = textsFor(locale, 'pawn');
  const tExperience = textsFor(locale, 'experience');
  const guest = (
    <ServiceGuestPanel service="pawn" signInHref="/auth/signin?redirect=/services/pawn" signInLabel={t('signIn')} />
  );
  return (
    <PageTexts
      locale={locale}
      namespaces={[
        ...(['buyback', 'buybackV2', 'calendar', 'conditionPicker', 'experience', 'itemCondition'] as const),
        ...(['mediaGallery', 'pawn', 'pawnDisposal', 'policy', 'refundRequest', 'refusals', 'requests'] as const),
        ...(['serviceBasket', 'serviceForm', 'serviceGuide', 'serviceHistory', 'serviceProgress'] as const),
      ]}
    >
      <section className="service-workspace mu-wrap py-12">
        <ServiceHeader service="pawn" title={t('title')} />
        <ServiceTerms title={tExperience('serviceTerms')}>
          <p>{t('intro')}</p>
          <p className="font-bold">{t('custodyNote')}</p>
          <p>{t('capNote')}</p>
        </ServiceTerms>
        <Suspense fallback={guest}>
          <PawnWorkspace guest={guest} />
        </Suspense>
      </section>
      <ServiceQuestions title={faqTitle} items={questions} />
    </PageTexts>
  );
};
