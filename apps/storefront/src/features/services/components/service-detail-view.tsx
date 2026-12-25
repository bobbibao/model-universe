import { Badge, Breadcrumb, Button, Icon, Timeline, type ITimelineItem } from '@mu/ui';
import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';
import { localizePath, type Locale } from '@/i18n/config';
import { Link } from '@/i18n/navigation';
import { PageTexts } from '@/i18n/page-texts';
import { textsFor } from '@/i18n/texts';
import { CONTACT } from '@/lib/contact';
import { FaqAccordionIsland } from '@/features/guides/islands/faq-accordion.island';
import { ALL_SERVICES, type CollectorServiceKey, type IServiceQuestion, serviceDetail } from '../data';
import { ServiceHelp } from './service-help';

export interface IServiceDetailViewProps {
  readonly locale: Locale;
  readonly serviceKey: CollectorServiceKey;
  readonly faqTitle?: string | undefined;
  readonly faqItems?: readonly IServiceQuestion[] | undefined;
  /** What the customer does on this page. Without it the page only explains the service. */
  readonly children?: ReactNode;
}

export const ServiceDetailView = async ({
  locale,
  serviceKey,
  faqTitle,
  faqItems,
  children,
}: IServiceDetailViewProps) => {
  const [tExperience, tContact] = await Promise.all([
    getTranslations({ locale, namespace: 'experience' }),
    getTranslations({ locale, namespace: 'contactHub' }),
  ]);
  const tCrumb = textsFor(locale, 'crumbs');
  const detail = serviceDetail(locale, serviceKey);

  const timelineItems: readonly ITimelineItem[] = detail.steps.map((step, index) => ({
    id: String(index),
    ...step,
    status: index === 0 ? 'current' : 'upcoming',
  }));

  const guide = (
    <>
      <div className="mt-8">
        <Timeline items={timelineItems} orientation="vertical" />
      </div>
      <div className="mt-8 flex flex-wrap gap-3 border-t border-ivory-line pt-6">
        <Button asChild variant={children ? 'secondary' : 'primary'}>
          <a href={CONTACT.zalo} target="_blank" rel="noopener noreferrer">
            {tContact('chatZalo')}
            <Icon name="arrow" size={16} />
          </a>
        </Button>
        <Button asChild variant="secondary">
          <Link href="/contact">{tContact('formTitle')}</Link>
        </Button>
      </div>
    </>
  );

  return (
    <div className="mu-wrap py-10">
      <div className="mx-auto max-w-4xl">
        <Breadcrumb
          ariaLabel={tCrumb('label')}
          items={[
            { label: tCrumb('home'), href: localizePath(locale, '/') },
            { label: tCrumb('services'), href: localizePath(locale, '/services') },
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
          <Badge tone="brand" appearance="soft" size="sm" className="max-w-full whitespace-normal">
            {detail.highlight}
          </Badge>
          <h1 className="mt-4 text-title-lg font-semibold text-navy-950">{detail.headline}</h1>
          <p className="mt-3 max-w-2xl text-base leading-relaxed text-muted">{detail.lead}</p>
          {children ? null : guide}
        </section>

        {children ? (
          <>
            <div className="mt-8">{children}</div>
            <section
              aria-labelledby="service-steps-heading"
              className="mt-10 rounded-panel border border-ivory-line bg-surface p-7 shadow-mu-sm sm:p-9"
            >
              <h2 id="service-steps-heading" className="text-title-md font-semibold text-navy-950">
                {tExperience('howItWorks')}
              </h2>
              {guide}
            </section>
          </>
        ) : null}

        {faqItems && faqItems.length > 0 ? (
          <section className="mt-10" aria-labelledby="service-faq-heading">
            <h2 id="service-faq-heading" className="mb-4 text-title-md font-semibold text-navy-950">
              {faqTitle}
            </h2>
            <FaqAccordionIsland items={faqItems} />
          </section>
        ) : null}
        <div className="mt-6">
          <PageTexts locale={locale} namespaces={['serviceGuide']}>
            <ServiceHelp />
          </PageTexts>
        </div>
      </div>
    </div>
  );
};
