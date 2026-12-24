'use client';

import { Badge, Icon, Tabs, type IconName } from '@mu/ui';
import { Link } from '@/i18n/navigation';
import { FaqAccordionIsland, type IFaqAccordionItem } from '@/features/guides/islands/faq-accordion.island';

export interface IServiceSummaryCardItem {
  readonly key: string;
  readonly number: string;
  readonly iconName: IconName;
  readonly name: string;
  readonly summary: string;
  readonly fact: string;
  readonly route: string;
  readonly actionLabel: string;
}

export interface IServicesTabsIslandProps {
  readonly servicesTabLabel: string;
  readonly faqTabLabel: string;
  readonly services: readonly IServiceSummaryCardItem[];
  readonly faqItems: readonly IFaqAccordionItem[];
}

export const ServicesTabsIsland = ({ servicesTabLabel, faqTabLabel, services, faqItems }: IServicesTabsIslandProps) => (
  <Tabs
    defaultValue="services"
    variant="underline"
    items={[
      {
        value: 'services',
        label: servicesTabLabel,
        content: (
          <ul className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2">
            {services.map((service) => (
              <li key={service.key}>
                <Link
                  href={service.route}
                  className="group flex h-full flex-col justify-between gap-4 rounded-card border border-ivory-line bg-surface p-6 shadow-mu-sm transition-all hover:border-brand hover:shadow-mu-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
                >
                  <div>
                    <div className="flex items-center justify-between gap-3">
                      <span className="inline-flex h-10 w-10 items-center justify-center rounded-control bg-fill text-navy-900">
                        <Icon name={service.iconName} size={20} />
                      </span>
                      <Badge tone="brand" appearance="soft" size="sm">
                        {service.number}
                      </Badge>
                    </div>
                    <h3 className="mt-4 text-title-xsm font-semibold text-navy-950 group-hover:text-brand">
                      {service.name}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-muted">{service.summary}</p>
                  </div>
                  <div className="flex items-center justify-between gap-3 border-t border-ivory-line pt-4">
                    <span className="text-xs font-medium text-ink">{service.fact}</span>
                    <span className="inline-flex items-center gap-1 text-sm font-medium text-brand">
                      {service.actionLabel}
                      <Icon name="arrow" size={16} />
                    </span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        ),
      },
      {
        value: 'faq',
        label: faqTabLabel,
        content: (
          <div className="mt-6">
            <FaqAccordionIsland items={faqItems} />
          </div>
        ),
      },
    ]}
  />
);
