'use client';

import { useCountdown } from '@mu/ui';
import { useTranslations } from 'next-intl';
import { ShopProductCard } from '@/features/catalog/components/shop-product-card';
import { Link } from '@/i18n/navigation';
import type { SaleEvent } from '../utils/data';
import { SaleMark } from '../components/sale-shelf';
import { toSaleCard } from '../utils/sale-card';
import '../components/sales.css';

interface ISaleEventProps {
  readonly event: SaleEvent;
}

/** `title` is missing where there was never such a sale. */
export const SaleEventOver = ({ title }: { readonly title?: string | undefined }) => {
  const t = useTranslations('sales');
  return (
    <section className="sale-zone mu-wrap mu-section">
      <div className="sale-message">
        <h1 className="text-2xl font-bold">{title ?? t('notFound')}</h1>
        <p>{t('ended')}</p>
        <div className="sale-hero-links">
          <Link href="/uu-dai#sale">{t('current')} →</Link>
          <Link href="/cua-hang">{t('explore')} ↗</Link>
        </div>
      </div>
    </section>
  );
};

const Clock = ({ event: { status, startsAt, endsAt } }: ISaleEventProps) => {
  const t = useTranslations('sales');
  const isUpcoming = status === 'upcoming';
  const countdown = useCountdown(isUpcoming ? startsAt : endsAt);
  if (!countdown) return null;
  return (
    <div className="sale-time" aria-label={t('remainingLabel')}>
      <span>{t(isUpcoming ? 'startsIn' : 'endsIn')}</span>
      {countdown.days > 0 ? <strong>{t('days', { count: countdown.days })}</strong> : null}
      <strong>{countdown.clock}</strong>
    </div>
  );
};

const SaleProducts = ({ event }: ISaleEventProps) => {
  const t = useTranslations('sales');
  const { status, products } = event;
  if (products.length === 0) return <p className="sale-message">{t('soldOut')}</p>;
  return (
    <div className="sale-products">
      {products.map((product) => {
        const isPlanned = status === 'upcoming' && product.discountPercent > 0;
        return (
          <div key={product.id} className={`relative${isPlanned ? ' has-planned' : ''}`}>
            {isPlanned ? (
              <span className="absolute left-2 top-2 z-10 rounded-full bg-danger px-2 py-0.5 text-xs font-bold text-white">
                −{product.discountPercent}%
              </span>
            ) : null}
            <ShopProductCard product={toSaleCard(product, event)} />
          </div>
        );
      })}
    </div>
  );
};

/** One sale on its own page: until when it runs, or when it starts, and every product in it. */
export const SaleEventPage = ({ event }: ISaleEventProps) => {
  const t = useTranslations('sales');
  const { title, description, status, maximumPercent, products } = event;
  if (status === 'ended') return <SaleEventOver title={title} />;
  const isUpcoming = status === 'upcoming';

  return (
    <section className="sale-zone mu-wrap mu-section" aria-label={title}>
      <div className="sale-hero">
        <div className="sale-hero-copy">
          <span className="sale-kicker">
            <span className="sale-live-dot" /> {t(isUpcoming ? 'soon' : 'running')}
          </span>
          <h1 className="text-3xl font-bold">{title}</h1>
          {description ? <p>{description}</p> : null}
          <Clock event={event} />
          <div className="sale-hero-links">
            <Link href="/cua-hang">{t('explore')} ↗</Link>
            <Link href="/uu-dai">{t('other')} →</Link>
          </div>
        </div>
        <SaleMark percent={maximumPercent} />
      </div>
      <div className="sale-section-label">
        <h2>{t(isUpcoming ? 'productsLater' : 'allProducts')}</h2>
        <span>{t('count', { count: products.length })}</span>
      </div>
      <SaleProducts event={event} />
    </section>
  );
};
