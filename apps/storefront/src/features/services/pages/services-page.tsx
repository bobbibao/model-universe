// Before the styles of the questions, which the components below bring along.
import '../components/service-guide.css';
import type { Locale } from '@/i18n/config';
import { PageTexts } from '@/i18n/page-texts';
import { textsFor } from '@/i18n/texts';
import { serviceQuestions } from '../utils/data';
import { ServiceExplorer } from '../components/service-explorer';
import { ServiceFaq } from '../components/service-faq';
import { ServiceHistory } from '../components/service-history';
import { ServicesTabs } from '../components/services-tabs';
import type { IShowcasePhoto } from '@/features/showcase/utils/showcase-photos';
import { ServiceTerms } from '../components/service-terms';
import { ServiceVisit } from '../components/service-visit';
import { ServicesHero } from '../components/services-hero';

export interface IServicesPageProps {
  readonly locale: Locale;
  readonly photos: readonly IShowcasePhoto[];
  readonly initialTab?: string | undefined;
}

export const ServicesPage = ({ locale, photos, initialTab }: IServicesPageProps) => {
  const t = textsFor(locale, 'services');
  const tExperience = textsFor(locale, 'experience');
  const faq = <ServiceFaq items={serviceQuestions(locale)} />;

  return (
    <>
      <ServicesHero locale={locale} photos={photos} />
      <PageTexts
        locale={locale}
        namespaces={[
          ...(['buyback', 'experience', 'mediaGallery', 'pawn', 'refusals'] as const),
          ...(['serviceGuide', 'serviceHub', 'serviceProgress', 'services'] as const),
        ]}
      >
        <ServicesTabs
          key={initialTab}
          initialTab={initialTab}
          services={
            <>
              <section className="sv-hub" aria-labelledby="services-hub-title">
                <header className="sv-section-head">
                  <h2 id="services-hub-title">{tExperience('hubTitle')}</h2>
                  <p>{tExperience('hubIntro')}</p>
                </header>
                <ServiceExplorer />
              </section>
              <ServiceVisit locale={locale} />
              <ServiceTerms title={tExperience('serviceTerms')}>
                <p>{t('subtitle')}</p>
                <p>{t('agreementNote')}</p>
              </ServiceTerms>
              <div className="sg-faq-divider">{faq}</div>
            </>
          }
          history={<ServiceHistory />}
          faq={faq}
        />
      </PageTexts>
    </>
  );
};
