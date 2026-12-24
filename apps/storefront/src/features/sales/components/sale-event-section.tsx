'use client';

import { Badge } from '@mu/ui';
import { useTranslations } from 'next-intl';
import { ShopProductCardIsland } from '@/features/catalog/islands/shop-product-card.island';
import type { Locale } from '@/i18n/config';
import { Link } from '@/i18n/navigation';
import type { SaleEvent } from '../data';
import { CountdownIsland } from '../islands/countdown.island';
import { toSaleCard } from '../sale-card';

interface ISaleEventSectionProps {
  readonly locale: Locale;
  readonly event: SaleEvent;
  readonly renderedAt: string;
  /** The page of the event, linked where the event is one of several offers. */
  readonly href?: string | undefined;
  /** Shows only the first of its products, and the way to all of them. */
  readonly limit?: number | undefined;
}

/** One sale that runs or is announced, with every product in it. */
export const SaleEventSection = ({ locale, event, renderedAt, href, limit }: ISaleEventSectionProps) => {
  const t = useTranslations('sales');
  const isUpcoming = event.status === 'upcoming';
  const titleId = `sale-${String(event.id)}`;
  const [Title, ProductsTitle] = href ? (['h2', 'h3'] as const) : (['h1', 'h2'] as const);

  return (
    <section className="mt-10" aria-labelledby={titleId}>
      <header className="flex flex-col gap-6 rounded-panel bg-navy-950 p-7 sm:flex-row sm:items-center sm:justify-between sm:p-9">
        <div className="flex max-w-2xl flex-col items-start gap-3">
          <Badge tone={isUpcoming ? 'gold' : 'danger'} appearance="solid" size="sm">
            {isUpcoming ? t('upcoming') : t('running')}
          </Badge>
          <Title id={titleId} className="text-title-lg font-semibold text-white">
            {event.title}
          </Title>
          {event.description ? <p className="text-sm leading-relaxed text-navy-300">{event.description}</p> : null}
          <CountdownIsland
            label={isUpcoming ? t('startsIn') : t('endsIn')}
            until={isUpcoming ? event.startsAt : event.endsAt}
            renderedAt={renderedAt}
          />
          {href ? (
            <Link
              href={href}
              className="inline-flex min-h-11 items-center text-sm font-medium text-gold hover:underline"
            >
              {t('open')}
            </Link>
          ) : null}
        </div>
        <p className="shrink-0 text-gold">
          <span className="block text-xs">{t('upTo')}</span>
          <strong className="text-5xl font-semibold">{event.maximumPercent}%</strong>
        </p>
      </header>

      <div className="mt-6 mb-4 flex flex-wrap items-center justify-between gap-4">
        <ProductsTitle className="text-title-sm font-semibold text-navy-950">
          {isUpcoming ? t('productsLater') : t('products', { count: event.products.length })}
        </ProductsTitle>
        {href && limit !== undefined && event.products.length > limit ? (
          <Link
            href={href}
            className="inline-flex min-h-11 items-center text-sm font-medium text-brand hover:underline"
          >
            {t('seeEvent', { count: event.products.length })}
          </Link>
        ) : null}
      </div>
      {event.products.length > 0 ? (
        <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
          {event.products.slice(0, limit).map((product) => (
            <ShopProductCardIsland key={product.id} product={toSaleCard(product, event)} locale={locale} />
          ))}
        </div>
      ) : (
        <p className="text-sm text-muted">{t('soldOut')}</p>
      )}
    </section>
  );
};
