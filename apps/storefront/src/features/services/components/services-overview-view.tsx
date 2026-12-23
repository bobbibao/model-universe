import { Badge, Breadcrumb, Button, Icon } from '@mu/ui';
import { getTranslations } from 'next-intl/server';
import { isEnglish, localizePath, type Locale } from '@/i18n/config';
import { addressLine, CONTACT } from '@/lib/contact';
import { ALL_SERVICES, FAQ_LIST, localizeFaq, SERVICE_FACTS } from '../data';
import { ServicesTabsIsland, type IServiceSummaryCardItem } from '../islands/services-tabs.island';

export interface IServicesOverviewViewProps {
  readonly locale: Locale;
}

export const ServicesOverviewView = async ({ locale }: IServicesOverviewViewProps) => {
  const [tServices, tExperience, tGuide, tContact] = await Promise.all([
    getTranslations({ locale, namespace: 'services' }),
    getTranslations({ locale, namespace: 'experience' }),
    getTranslations({ locale, namespace: 'serviceGuide' }),
    getTranslations({ locale, namespace: 'contactHub' }),
  ]);
  const isEn = isEnglish(locale);
  const localizedFaq = localizeFaq(FAQ_LIST, isEn);

  const factsByKey = {
    sell: isEn ? `Up to ${SERVICE_FACTS.sellMaxPercent}%` : `Tới ${SERVICE_FACTS.sellMaxPercent}%`,
    trade: isEn ? 'Flexible top-up' : 'Bù chênh lệch linh hoạt',
    pawn: isEn ? `${SERVICE_FACTS.pawnPercent}% · 0.3%/day` : `${SERVICE_FACTS.pawnPercent}% · 0.3%/ngày`,
    partner: isEn ? 'Consign & list' : 'Ký gửi & đồng bán',
    reserve: isEn
      ? `From ${SERVICE_FACTS.holdMinPercent}% · ${SERVICE_FACTS.holdMinDays}–${SERVICE_FACTS.holdMaxDays}d`
      : `Cọc từ ${SERVICE_FACTS.holdMinPercent}% · ${SERVICE_FACTS.holdMinDays}–${SERVICE_FACTS.holdMaxDays} ngày`,
    loyalty: isEn ? 'Points & tier perks' : 'Tích điểm & ưu đãi hạng',
  } as const;

  const serviceCards: readonly IServiceSummaryCardItem[] = ALL_SERVICES.map((service, index) => ({
    key: service.key,
    number: String(index + 1).padStart(2, '0'),
    iconName: service.iconName,
    name: tExperience(`serviceNames.${service.key}`),
    summary: tExperience(`serviceSummary.${service.key}`),
    fact: factsByKey[service.key],
    route: service.route,
    actionLabel: tGuide('start'),
  }));

  return (
    <div className="mu-wrap py-10">
      <Breadcrumb
        items={[{ label: isEn ? 'Home' : 'Trang chủ', href: localizePath(locale, '/') }, { label: tServices('title') }]}
        className="mb-5"
      />

      <section className="rounded-panel bg-navy-950 p-7 text-cream sm:p-10">
        <Badge tone="gold" appearance="soft" size="sm">
          Model Universe
        </Badge>
        <h1 className="mt-4 max-w-2xl text-title-xl font-semibold tracking-tight text-white">
          {tExperience('hubTitle')}
        </h1>
        <p className="mt-3 max-w-2xl text-base leading-relaxed text-navy-300">{tExperience('hubIntro')}</p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Button asChild variant="primary">
            <a href={CONTACT.zalo} target="_blank" rel="noopener noreferrer">
              {tContact('chatZalo')}
              <Icon name="arrow" size={16} />
            </a>
          </Button>
          <Button asChild variant="secondary" className="border-white/25 bg-navy-900 text-white hover:bg-navy-800">
            <a href={CONTACT.tel}>
              <Icon name="phone" size={16} />
              {CONTACT.phoneDisplay}
            </a>
          </Button>
        </div>
      </section>

      <section className="mt-10" aria-labelledby="services-directory-heading">
        <h2 id="services-directory-heading" className="sr-only">
          {tServices('title')}
        </h2>
        <ServicesTabsIsland
          servicesTabLabel={tGuide('tabServices')}
          faqTabLabel={tGuide('tabFaq')}
          services={serviceCards}
          faqItems={localizedFaq}
        />
      </section>

      <section className="mt-12 grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-card border border-ivory-line bg-surface p-6 shadow-mu-sm">
          <h2 className="text-title-sm font-semibold text-navy-950">{tContact('showroomTitle')}</h2>
          <p className="mt-2 text-sm text-ink">{addressLine(locale)}</p>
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
