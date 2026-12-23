import { Badge, Breadcrumb, Button, Icon, Timeline, type ITimelineItem } from '@mu/ui';
import { getTranslations } from 'next-intl/server';
import { isEnglish, localizePath, type Locale } from '@/i18n/config';
import { Link } from '@/i18n/navigation';
import { CONTACT } from '@/lib/contact';
import { FaqAccordionIsland } from '@/features/guides/islands/faq-accordion.island';
import { ALL_SERVICES, SERVICE_DETAILS, type CollectorServiceKey, type IServiceFaqItem } from '../data';

export interface IServiceDetailViewProps {
  readonly locale: Locale;
  readonly serviceKey: CollectorServiceKey;
  readonly faqTitle?: string | undefined;
  readonly faqItems?: readonly IServiceFaqItem[] | undefined;
}

export const ServiceDetailView = async ({ locale, serviceKey, faqTitle, faqItems }: IServiceDetailViewProps) => {
  const [tExperience, tContact] = await Promise.all([
    getTranslations({ locale, namespace: 'experience' }),
    getTranslations({ locale, namespace: 'contactHub' }),
  ]);
  const isEn = isEnglish(locale);
  const detail = SERVICE_DETAILS[serviceKey];

  const timelineItems: readonly ITimelineItem[] = detail.steps.map((step, index) => ({
    id: step.id,
    title: isEn ? step.titleEn : step.titleVi,
    description: isEn ? step.descriptionEn : step.descriptionVi,
    status: index === 0 ? 'current' : 'upcoming',
  }));

  return (
    <div className="mu-wrap py-10">
      <div className="mx-auto max-w-4xl">
        <Breadcrumb
          items={[
            { label: isEn ? 'Home' : 'Trang chủ', href: localizePath(locale, '/') },
            { label: isEn ? 'Services' : 'Dịch vụ', href: localizePath(locale, '/services') },
            { label: tExperience(`serviceNames.${serviceKey}`) },
          ]}
          className="mb-4"
        />

        <nav
          aria-label={tExperience('collectorServices')}
          className="mb-6 flex flex-wrap gap-2 border-b border-ivory-line pb-4"
        >
          {ALL_SERVICES.map((service) => {
            const isCurrent = service.key === serviceKey;
            return (
              <Link
                key={service.key}
                href={service.route}
                aria-current={isCurrent ? 'page' : undefined}
                className={`inline-flex min-h-11 items-center gap-2 rounded-control px-3.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand ${
                  isCurrent
                    ? 'bg-navy-950 text-white'
                    : 'border border-ivory-line bg-surface text-ink hover:border-brand hover:text-brand'
                }`}
              >
                <Icon name={service.iconName} size={16} />
                <span>{tExperience(`serviceNames.${service.key}`)}</span>
              </Link>
            );
          })}
        </nav>

        <section className="rounded-panel border border-ivory-line bg-surface p-7 shadow-mu-sm sm:p-9">
          <Badge tone="brand" appearance="soft" size="sm">
            {isEn ? detail.highlightEn : detail.highlightVi}
          </Badge>
          <h1 className="mt-4 text-title-lg font-semibold text-navy-950">
            {isEn ? detail.headlineEn : detail.headlineVi}
          </h1>
          <p className="mt-3 max-w-2xl text-base leading-relaxed text-muted">{isEn ? detail.leadEn : detail.leadVi}</p>

          <div className="mt-8">
            <Timeline items={timelineItems} orientation="vertical" />
          </div>

          <div className="mt-8 flex flex-wrap gap-3 border-t border-ivory-line pt-6">
            <Button asChild variant="primary">
              <a href={CONTACT.zalo} target="_blank" rel="noopener noreferrer">
                {tContact('chatZalo')}
                <Icon name="arrow" size={16} />
              </a>
            </Button>
            <Button asChild variant="secondary">
              <Link href="/contact">{tContact('formTitle')}</Link>
            </Button>
          </div>
        </section>

        {faqItems && faqItems.length > 0 ? (
          <section className="mt-10" aria-labelledby="service-faq-heading">
            <h2 id="service-faq-heading" className="mb-4 text-title-md font-semibold text-navy-950">
              {faqTitle ?? (isEn ? 'Frequently asked questions' : 'Câu hỏi thường gặp')}
            </h2>
            <FaqAccordionIsland items={faqItems} />
          </section>
        ) : null}
      </div>
    </div>
  );
};
