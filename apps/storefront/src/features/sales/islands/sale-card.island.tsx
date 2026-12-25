'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import { ProductImage } from '@/components/product-image';
import { Link } from '@/i18n/navigation';
import { cssVariables } from '@/lib/css-variables';
import { useCountUp } from '@/lib/use-count-up';
import { useShopFormat } from '@/lib/use-shop-format';
import type { SaleEvent } from '../data';

const SHOWN_PRODUCTS = 3;
const SECOND_MS = 1000;
const DAY = 86_400;
const HOUR = 3600;

const BoltIcon = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M13.2 2 4.5 13.4h6.1L9.8 22l8.7-11.4h-6.1L13.2 2Z" />
  </svg>
);

const Ribbon = ({ text, isReverse = false }: { readonly text: string; readonly isReverse?: boolean }) => {
  const line = `${Array.from({ length: 8 }, () => text).join('  ✦  ')}\u00A0\u00A0✦\u00A0\u00A0`;
  return (
    <div className={`sale-fx-ribbon${isReverse ? ' is-reverse' : ''}`} aria-hidden="true">
      <div>
        <span>{line}</span>
        <span>{line}</span>
      </div>
    </div>
  );
};

interface ISaleProps {
  readonly event: SaleEvent;
}

const Stage = ({ event: { maximumPercent } }: ISaleProps) => {
  const t = useTranslations('saleSplash');
  const percent = useCountUp(maximumPercent, { delayMs: 500, easing: 4 });
  const ribbon = t('ribbon', { percent: maximumPercent });
  return (
    <div className="sale-fx-stage">
      <span className="sale-fx-rays" aria-hidden="true" />
      <span className="sale-fx-glow" aria-hidden="true" />
      <Ribbon text={ribbon} />
      <Ribbon text={ribbon} isReverse />
      <img className="sale-fx-logo" src="/brand/logo-full.webp?v=20261213" alt="Model Universe" />
      <span className="sale-fx-mascot" aria-hidden="true" />
      <div className="sale-fx-hero">
        <span className="sale-fx-kicker">
          <BoltIcon />
          {t('kicker')}
        </span>
        <p className="sale-fx-upto">{t('upTo')}</p>
        <p className="sale-fx-percent" aria-label={`-${String(maximumPercent)}%`}>
          <span className="sale-fx-minus">-</span>
          {percent}
          <span className="sale-fx-sign">%</span>
        </p>
      </div>
    </div>
  );
};

const Timer = ({ event: { endsAt } }: ISaleProps) => {
  const t = useTranslations('saleSplash');
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => {
      setNow(Date.now());
    }, SECOND_MS);
    return () => {
      clearInterval(timer);
    };
  }, []);
  const left = Math.max(0, Date.parse(endsAt) - now);
  if (left === 0) return null;
  const seconds = Math.floor(left / SECOND_MS);
  const days = Math.floor(seconds / DAY);
  const units: readonly (readonly [value: number, label: string])[] = [
    ...(days > 0 ? [[days, t('days')] as const] : []),
    [Math.floor((seconds % DAY) / HOUR), t('hours')],
    [Math.floor((seconds % HOUR) / 60), t('minutes')],
    [seconds % 60, t('seconds')],
  ];
  return (
    <div className="sale-fx-timer" role="timer" aria-label={t('endsIn')}>
      <span className="sale-fx-timer-label">{t('endsIn')}</span>
      <div className="sale-fx-timer-units">
        {units.map(([value, label]) => (
          <span key={label} className="sale-fx-unit">
            {/* A new number comes in with its own movement. */}
            <b key={value}>{String(value).padStart(2, '0')}</b>
            <small>{label}</small>
          </span>
        ))}
      </div>
    </div>
  );
};

export interface ISaleCardIslandProps extends ISaleProps {
  readonly onClose: () => void;
}

/** The highest discount in large, the best products of the sale and the time that is left. */
export const SaleCardIsland = ({ event, onClose }: ISaleCardIslandProps) => {
  const t = useTranslations('saleSplash');
  const { money } = useShopFormat();
  const { id, title, description, products } = event;
  const shown = products.slice(0, SHOWN_PRODUCTS);
  const more = products.length - shown.length;
  const card = useRef<HTMLDivElement>(null);
  useEffect(() => {
    card.current?.focus({ preventScroll: true });
  }, []);

  return (
    <div className="sale-fx-card" ref={card} tabIndex={-1}>
      <button type="button" className="sale-fx-close" onClick={onClose} aria-label={t('close')}>
        <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
          <path d="M5 5l10 10M15 5L5 15" />
        </svg>
      </button>
      <Stage event={event} />
      <div className="sale-fx-body">
        <h2 className="sale-fx-title" id="sale-fx-title">
          {title}
        </h2>
        {description ? <p className="sale-fx-description">{description}</p> : null}
        {shown.length > 0 ? (
          <ul className="sale-fx-products" data-count={shown.length}>
            {shown.map((product, index) => (
              <li key={product.id} style={cssVariables({ '--i': index })}>
                <Link href={`/san-pham/${product.slug}`} onClick={onClose} className="sale-fx-product">
                  <span className="sale-fx-product-image">
                    <ProductImage src={product.imageUrl} alt={product.name} sizes="120px" className="object-contain" />
                    <b className="sale-fx-tag">-{product.discountPercent}%</b>
                  </span>
                  <span className="sale-fx-product-name">{product.name}</span>
                  <span className="sale-fx-product-price">
                    <strong>{money(product.salePriceVnd)}</strong>
                    <s>{money(product.listPriceVnd)}</s>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : null}
        {more > 0 ? <p className="sale-fx-more">{t('more', { count: more })}</p> : null}
        <Timer event={event} />
        <div className="sale-fx-actions">
          <Link href={`/su-kien/${String(id)}`} className="sale-fx-primary" onClick={onClose}>
            <BoltIcon />
            {t('cta')}
          </Link>
          <button type="button" className="sale-fx-secondary" onClick={onClose}>
            {t('later')}
          </button>
        </div>
      </div>
    </div>
  );
};
