'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { ShopProductCard } from '@/features/catalog/components/shop-product-card';
import { Link } from '@/i18n/navigation';
import type { SaleEvent } from '../utils/data';
import { toSaleCard } from '../utils/sale-card';
import { SaleMark } from './sale-mark';
import '../styles/sales.css';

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

export interface ISaleShelfProps {
  readonly events: readonly SaleEvent[];
  /** When the server drew the page, so that the first picture in the browser is the same. */
  readonly renderedAt: string;
  /** Every product of the sale instead of the first ones. */
  readonly isFull?: boolean;
}

/** The sales that run now, one at a time. Without one there is no shelf. */
export const SaleShelf = ({ events, renderedAt, isFull = false }: ISaleShelfProps) => {
  const t = useTranslations('sales');
  const [chosenId, setChosenId] = useState<number>();
  const [now, setNow] = useState(() => Date.parse(renderedAt));

  const hasLive = events.some(({ endsAt }) => Date.parse(endsAt) > now);

  useEffect(() => {
    setChosenId(Number(new URLSearchParams(globalThis.location.search).get('event')));
  }, []);

  useEffect(() => {
    if (!hasLive) return undefined;
    let timer: ReturnType<typeof setInterval> | undefined;
    const stop = (): void => {
      clearInterval(timer);
      timer = undefined;
    };
    const start = (): void => {
      if (timer !== undefined || document.visibilityState === 'hidden') return;
      timer = setInterval(() => {
        setNow(Date.now());
      }, MINUTE_MS / 2);
    };
    const onVisibilityChange = (): void => {
      if (document.visibilityState === 'hidden') {
        stop();
        return;
      }
      setNow(Date.now());
      start();
    };

    start();
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      stop();
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [hasLive]);

  const live = events.filter(({ endsAt }) => Date.parse(endsAt) > now);
  const event = live.find(({ id }) => id === chosenId) ?? live[0];
  if (!event) return null;
  const { products } = event;

  return (
    <section className="sale-zone mu-wrap mu-section" aria-label={t('events')}>
      <SaleHero event={event} minutesLeft={Math.floor((Date.parse(event.endsAt) - now) / MINUTE_MS)} />
      {live.length > 1 ? (
        <div className="sale-tabs" aria-label={t('choose')}>
          {live.map(({ id, title, products: { length } }) => (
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
          <ShopProductCard key={product.id} product={toSaleCard(product, event)} />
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
