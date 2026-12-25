'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { ShopProductCardIsland } from '@/features/catalog/islands/shop-product-card.island';
import { Link } from '@/i18n/navigation';
import type { SaleEvent } from '../data';
import { toSaleCard } from '../sale-card';
import '../sales.css';

const MINUTE_MS = 60_000;
const MINUTES_A_DAY = 1440;
const SHORT = 4;

interface ISaleHeroProps {
  readonly event: SaleEvent;
  readonly minutesLeft: number;
}

const SaleHero = ({ event, minutesLeft }: ISaleHeroProps) => {
  const t = useTranslations('sales');
  return (
    <div className="sale-hero">
      <div className="sale-hero-copy">
        <span className="sale-kicker">
          <span className="sale-live-dot" /> {t('event')}
        </span>
        <h2>{event.title}</h2>
        <p>{event.description}</p>
        <div className="sale-time" aria-label={t('remainingLabel')}>
          <span>{t('endsIn')}</span>
          <strong>{t('days', { count: Math.floor(minutesLeft / MINUTES_A_DAY) })}</strong>
          <strong>{t('hours', { count: Math.floor((minutesLeft % MINUTES_A_DAY) / 60) })}</strong>
          <strong>{t('minutes', { count: minutesLeft % 60 })}</strong>
        </div>
        <div className="sale-hero-links">
          <Link href="/cua-hang">{t('explore')} ↗</Link>
          <Link href={`/su-kien/${String(event.id)}`}>{t('seeEvent', { count: event.products.length })} →</Link>
        </div>
      </div>
      <SaleMark percent={event.maximumPercent} />
    </div>
  );
};

/** The highest discount, large beside the words. */
export const SaleMark = ({ percent }: { readonly percent: number }) => {
  const t = useTranslations('sales');
  return (
    <div className="sale-hero-mark" aria-label={t('maximum')}>
      <span>{t('upTo')}</span>
      <strong>
        {percent}
        <small>%</small>
      </strong>
      <span>{t('realStock')}</span>
    </div>
  );
};

export interface ISaleShelfIslandProps {
  readonly events: readonly SaleEvent[];
  /** When the server drew the page, so that the first picture in the browser is the same. */
  readonly renderedAt: string;
  /** Every product of the sale instead of the first ones. */
  readonly isFull?: boolean;
}

/** The sales that run now, one at a time. Without one there is no shelf. */
export const SaleShelfIsland = ({ events, renderedAt, isFull = false }: ISaleShelfIslandProps) => {
  const t = useTranslations('sales');
  const [chosenId, setChosenId] = useState<number>();
  const [now, setNow] = useState(() => Date.parse(renderedAt));

  useEffect(() => {
    setChosenId(Number(new URLSearchParams(globalThis.location.search).get('event')));
    const timer = setInterval(() => {
      setNow(Date.now());
    }, MINUTE_MS / 2);
    return () => {
      clearInterval(timer);
    };
  }, []);

  const event = events.find(({ id }) => id === chosenId) ?? events[0];
  if (!event || Date.parse(event.endsAt) <= now) return null;
  const { products } = event;

  return (
    <section className="sale-zone mu-wrap mu-section" aria-label={t('events')}>
      <SaleHero event={event} minutesLeft={Math.floor((Date.parse(event.endsAt) - now) / MINUTE_MS)} />
      {events.length > 1 ? (
        <div className="sale-tabs" aria-label={t('choose')}>
          {events.map(({ id, title, products: { length } }) => (
            <button
              type="button"
              aria-pressed={id === event.id}
              key={id}
              onClick={() => {
                setChosenId(id);
              }}
            >
              {title}
              <span>{length}</span>
            </button>
          ))}
        </div>
      ) : null}
      <div className="sale-section-label">
        <h3>{t('lessTitle')}</h3>
        <span>{t('onOffer', { count: products.length })}</span>
      </div>
      <div className="sale-products">
        {products.slice(0, isFull ? undefined : SHORT).map((product) => (
          <ShopProductCardIsland key={product.id} product={toSaleCard(product, event)} />
        ))}
      </div>
      <div className="sale-member-strip">
        <span className="sale-member-icon">
          10<span>%</span>
        </span>
        <div>
          <strong>{t('memberTitle')}</strong>
          <p>{t('memberText')}</p>
        </div>
        <Link href="/services/loyalty">{t('memberLink')} ↗</Link>
      </div>
    </section>
  );
};
