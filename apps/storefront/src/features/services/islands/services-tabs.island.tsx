'use client';

import { Badge, Icon, Tabs, type IconName } from '@mu/ui';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { Link } from '@/i18n/navigation';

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
  readonly services: readonly IServiceSummaryCardItem[];
  /** What the customer asked the shop for so far. */
  readonly history: ReactNode;
  readonly faq: ReactNode;
  /** Which tab a link asks for: `history` or `faq`. */
  readonly initialTab?: string | undefined;
}

export const ServicesTabsIsland = ({ services, history, faq, initialTab }: IServicesTabsIslandProps) => {
  const t = useTranslations('serviceGuide');
  return (
    <Tabs
      defaultValue={initialTab === 'history' || initialTab === 'faq' ? initialTab : 'services'}
      variant="underline"
      items={[
        {
          value: 'services',
          label: t('tabServices'),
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
          value: 'history',
          label: t('tabHistory'),
          content: <div className="mt-6">{history}</div>,
        },
        {
          value: 'faq',
          label: t('tabFaq'),
          content: <div className="mt-6">{faq}</div>,
        },
      ]}
    />
  );
};
