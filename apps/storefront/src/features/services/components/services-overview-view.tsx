import { Badge, Breadcrumb, Button, Icon } from '@mu/ui';
import { getTranslations } from 'next-intl/server';
import { localizePath, type Locale } from '@/i18n/config';
import { AllRequestsIsland } from '@/features/trade-in/islands/all-requests.island';
import { ChannelMark } from '@/features/shell/components/channel-mark';
import { Link } from '@/i18n/navigation';
import { PageTexts } from '@/i18n/page-texts';
import { textsFor } from '@/i18n/texts';
import { CONTACT } from '@/lib/contact';
import { ALL_SERVICES, serviceFact, serviceQuestions } from '../data';
import { ServiceFaqIsland } from '../islands/service-faq.island';
import { ServicesTabsIsland, type IServiceSummaryCardItem } from '../islands/services-tabs.island';

export interface IServicesOverviewViewProps {
  readonly locale: Locale;
  readonly initialTab?: string | undefined;
}

export const ServicesOverviewView = async ({ locale, initialTab }: IServicesOverviewViewProps) => {
  const [tServices, tExperience, tGuide, tContact] = await Promise.all([
    getTranslations({ locale, namespace: 'services' }),
    getTranslations({ locale, namespace: 'experience' }),
    getTranslations({ locale, namespace: 'serviceGuide' }),
    getTranslations({ locale, namespace: 'contactHub' }),
  ]);
  const tCrumb = textsFor(locale, 'crumbs');

  const serviceCards: readonly IServiceSummaryCardItem[] = ALL_SERVICES.map((service, index) => ({
    key: service.key,
    number: String(index + 1).padStart(2, '0'),
    iconName: service.iconName,
    name: tExperience(`serviceNames.${service.key}`),
    summary: tExperience(`serviceSummary.${service.key}`),
    fact: serviceFact(locale, service.key),
    route: service.route,
    actionLabel: tGuide('start'),
  }));

  return (
    <div className="mu-wrap py-10">
      <Breadcrumb
        ariaLabel={tCrumb('label')}
        items={[{ label: tCrumb('home'), href: localizePath(locale, '/') }, { label: tServices('title') }]}
        className="mb-5"
      />

      <section className="rounded-panel bg-navy-950 p-7 text-cream sm:p-10">
        <Badge tone="gold" appearance="soft" size="sm" className="max-w-full whitespace-normal">
          {tGuide('heroWhere')}
        </Badge>
        <h1 className="mt-4 max-w-2xl text-title-xl font-semibold tracking-tight text-white">{tGuide('heroTitle')}</h1>
        <p className="mt-3 max-w-2xl text-base leading-relaxed text-navy-300">{tGuide('heroIntro')}</p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Button asChild variant="primary">
            <Link href="/services/sell">
              {tGuide('heroPrimary')}
              <Icon name="arrow" size={16} />
            </Link>
          </Button>
          <Button asChild variant="secondary" className="border-white/25 bg-navy-900 text-white hover:bg-navy-800">
            <a href={CONTACT.zalo} target="_blank" rel="noopener noreferrer">
              <ChannelMark name="zalo" size={22} />
              {tGuide('heroSecondary')}
            </a>
          </Button>
          <Button asChild variant="secondary" className="border-white/25 bg-navy-900 text-white hover:bg-navy-800">
            <a href={CONTACT.tel}>
              <Icon name="phone" size={16} />
              {CONTACT.phoneDisplay}
            </a>
          </Button>
        </div>
        <ul
          aria-label={tGuide('trustTitle')}
          className="mt-6 flex flex-col gap-2 text-sm text-navy-300 sm:flex-row sm:gap-6"
        >
          {(['trustRules', 'trustTracking', 'trustMoney'] as const).map((key) => (
            <li key={key} className="flex items-center gap-2">
              <Icon name="check" size={16} className="shrink-0 text-brand-glow" />
              {tGuide(key)}
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-10" aria-labelledby="services-directory-heading">
        <h2 id="services-directory-heading" className="sr-only">
          {tServices('title')}
        </h2>
        <PageTexts locale={locale} namespaces={['account', 'refusals', 'serviceGuide', 'tradeIn']}>
          <ServicesTabsIsland
            key={initialTab}
            services={serviceCards}
            history={<AllRequestsIsland />}
            faq={<ServiceFaqIsland items={serviceQuestions(locale)} />}
            initialTab={initialTab}
          />
        </PageTexts>
      </section>

      <section className="mt-12 grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-card border border-ivory-line bg-surface p-6 shadow-mu-sm">
          <h2 className="text-title-sm font-semibold text-navy-950">{tContact('showroomTitle')}</h2>
          <p className="mt-2 text-sm text-ink">{tContact('addressLine')}</p>
          <p className="mt-1.5 flex items-center gap-2 text-sm text-muted">
            <Icon name="clock" size={15} />
            <span>{tContact('hoursValue', { hours: CONTACT.hours })}</span>
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            <Button asChild variant="primary">
              <a href={CONTACT.mapsUrl} target="_blank" rel="noopener noreferrer">
                <Icon name="pin" size={16} />
                {tContact('directions')}
              </a>
            </Button>
            <Button asChild variant="secondary">
              <a href={CONTACT.tel}>
                <Icon name="phone" size={16} />
                {CONTACT.phoneDisplay}
              </a>
            </Button>
          </div>
        </div>

        <div className="rounded-card border border-ivory-line bg-surface p-6 shadow-mu-sm">
          <h2 className="text-title-sm font-semibold text-navy-950">{tExperience('serviceTerms')}</h2>
          <p className="mt-3 text-sm leading-relaxed text-muted">{tServices('subtitle')}</p>
          <p className="mt-2 text-sm leading-relaxed text-muted">{tServices('agreementNote')}</p>
        </div>
      </section>
    </div>
  );
};
