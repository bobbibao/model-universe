// Before the styles of the questions, which the components below bring along.
import '../service-guide.css';
import type { Locale } from '@/i18n/config';
import { PageTexts } from '@/i18n/page-texts';
import { textsFor } from '@/i18n/texts';
import { serviceQuestions } from '../data';
import { ServiceExplorerIsland } from '../islands/service-explorer.island';
import { ServiceFaqIsland } from '../islands/service-faq.island';
import { ServiceHistoryIsland } from '../islands/service-history.island';
import { ServicesTabsIsland } from '../islands/services-tabs.island';
import type { IShowcasePhoto } from '@/features/showcase/showcase-photos';
import { ServiceTerms } from './service-terms';
import { ServiceVisit } from './service-visit';
import { ServicesHero } from './services-hero';

export interface IServicesOverviewViewProps {
  readonly locale: Locale;
  readonly photos: readonly IShowcasePhoto[];
  readonly initialTab?: string | undefined;
}

export const ServicesOverviewView = ({ locale, photos, initialTab }: IServicesOverviewViewProps) => {
  const t = textsFor(locale, 'services');
  const tExperience = textsFor(locale, 'experience');
  const faq = <ServiceFaqIsland items={serviceQuestions(locale)} />;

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
        <ServicesTabsIsland
          key={initialTab}
          initialTab={initialTab}
          services={
            <>
              <section className="sv-hub" aria-labelledby="services-hub-title">
                <header className="sv-section-head">
                  <h2 id="services-hub-title">{tExperience('hubTitle')}</h2>
                  <p>{tExperience('hubIntro')}</p>
                </header>
                <ServiceExplorerIsland />
              </section>
              <ServiceVisit locale={locale} />
              <ServiceTerms title={tExperience('serviceTerms')}>
                <p>{t('subtitle')}</p>
                <p>{t('agreementNote')}</p>
              </ServiceTerms>
              <div className="sg-faq-divider">{faq}</div>
            </>
          }
          history={<ServiceHistoryIsland />}
          faq={faq}
        />
      </PageTexts>
    </>
  );
};
