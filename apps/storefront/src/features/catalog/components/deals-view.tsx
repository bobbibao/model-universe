'use client';

import { Badge, Breadcrumb, formatVnd, Icon } from '@mu/ui';
import { useTranslations } from 'next-intl';
import { SaleEventSection } from '@/features/sales/components/sale-event-section';
import type { SaleEvent } from '@/features/sales/data';
import { localizePath, type Locale } from '@/i18n/config';
import { FREESHIP_TIERS } from '@/lib/shipping-offers';

export interface IDealsViewProps {
  readonly locale: Locale;
  /** The sales that run now. */
  readonly events: readonly SaleEvent[];
  readonly renderedAt: string;
}

export const DealsView = ({ locale, events, renderedAt }: IDealsViewProps) => {
  const t = useTranslations('deals');
  const tCrumb = useTranslations('crumbs');
  return (
    <div className="mu-wrap py-10">
      <Breadcrumb
        items={[{ label: tCrumb('home'), href: localizePath(locale, '/') }, { label: tCrumb('deals') }]}
        className="mb-5"
      />

      <section className="rounded-panel bg-navy-950 p-7 text-cream sm:p-10">
        <Badge tone="gold" appearance="soft" size="sm">
          {t('badge')}
        </Badge>
        <h1 className="mt-4 text-title-xl font-semibold text-white">{t('title')}</h1>
        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
          {FREESHIP_TIERS.map((tier) => (
            <div key={tier.code} className="rounded-card border border-white/15 bg-navy-900/75 p-5">
              <div className="flex items-center justify-between gap-3">
                <span className="inline-flex items-center gap-2 text-sm font-semibold text-gold">
                  <Icon name="truck" size={16} />
                  {tier.code}
                </span>
                <Badge tone="brand" appearance="solid" size="sm">
                  -{formatVnd(tier.maxShippingVnd, locale)}
                </Badge>
              </div>
              <p className="mt-2 text-sm text-navy-300">
                {t('shippingTier', {
                  maxShipping: formatVnd(tier.maxShippingVnd, locale),
                  minOrder: formatVnd(tier.minOrderVnd, locale),
                })}
              </p>
            </div>
          ))}
        </div>
      </section>

      {events.map((event) => (
        <SaleEventSection
          key={event.id}
          locale={locale}
          event={event}
          renderedAt={renderedAt}
          href={`/su-kien/${String(event.id)}`}
        />
      ))}
    </div>
  );
};
