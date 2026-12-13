'use client';

import { CSSProperties, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import Link, { usePathname } from '@/i18n/navigation';
import Api from '@/core/client/api/Api';
import ProductImage from '@/components/ProductImage';
import { lockPageScroll } from '@/shared/client/utils/scrollLock';
import { formatVND } from '@/shared/server/utils/utils';
import { productPath } from '@/shared/slug';

interface SaleProduct {
  id: number;
  slug?: string | null;
  name: string;
  imageUrl?: string | null;
  price: number;
  salePrice: number;
  discountPercent: number;
}
interface SaleEvent {
  id: number;
  title: string;
  description?: string | null;
  endsAt: string;
  maximumPercent: number;
  products: SaleProduct[];
}

// Pages where a full-screen announcement would interrupt a task, or where the sale is already in front of the customer.
const HIDDEN_ON = [/\/cart/, /\/checkout/, /\/auth\//, /\/user-profile/, /\/su-kien\//, /\/thank-you/, /\/admin/];
const SHOW_AFTER_MS = 1600;

const reducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// Once per event per day on this device.
const today = () => new Date().toLocaleDateString('en-CA');
const seenKey = (eventId: number) => `mu-sale-seen:${eventId}`;
const seenToday = (eventId: number) => {
  try {
    return localStorage.getItem(seenKey(eventId)) === today();
  } catch {
    return true;
  }
};
const markSeen = (eventId: number) => {
  try {
    localStorage.setItem(seenKey(eventId), today());
  } catch {
    /* private mode: the splash may show again, which is harmless */
  }
};

function useCountUp(to: number, delay = 500, duration = 900) {
  const [value, setValue] = useState(0);
  useEffect(() => {
    if (reducedMotion()) {
      setValue(to);
      return;
    }
    let frame = 0;
    const start = performance.now() + delay;
    const tick = (now: number) => {
      const progress = Math.min(1, Math.max(0, (now - start) / duration));
      setValue(Math.round(to * (1 - Math.pow(1 - progress, 4))));
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [to, delay, duration]);
  return value;
}

function useRemaining(endsAt: string) {
  const end = new Date(endsAt).getTime();
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const left = Math.max(0, end - now);
  return {
    left,
    days: Math.floor(left / 86_400_000),
    hours: Math.floor((left % 86_400_000) / 3_600_000),
    minutes: Math.floor((left % 3_600_000) / 60_000),
    seconds: Math.floor((left % 60_000) / 1000),
  };
}

const HOT = ['#ff3d5a', '#ff7a1a', '#ffd23f', '#ffffff', '#ff4fa3', '#ffe08a'];

// Two bursts: streamers fly out from the big number, then price-tag shaped pieces rain down.
function Burst() {
  const pieces = useMemo(
    () =>
      Array.from({ length: 72 }, (_, index) => {
        const angle = Math.random() * Math.PI * 2,
          distance = 200 + Math.random() * 460;
        const rain = index % 4 === 0;
        return {
          index,
          rain,
          style: {
            '--x': `${Math.round(Math.cos(angle) * distance)}px`,
            '--y': `${Math.round(Math.sin(angle) * distance * 0.75 - 140)}px`,
            '--sx': `${Math.round(Math.random() * 100)}vw`,
            '--r': `${Math.round(Math.random() * 900 - 450)}deg`,
            '--d': `${(rain ? 0.6 + Math.random() * 1.6 : Math.random() * 0.3).toFixed(2)}s`,
            '--t': `${(rain ? 2.6 + Math.random() * 1.6 : 1.5 + Math.random() * 1.2).toFixed(2)}s`,
            '--c': HOT[index % HOT.length],
            '--w': `${6 + Math.round(Math.random() * 6)}px`,
            '--h': `${index % 3 === 0 ? 6 : 12 + Math.round(Math.random() * 10)}px`,
          } as CSSProperties,
        };
      }),
    [],
  );
  return (
    <div className="sale-fx-burst" aria-hidden="true">
      {pieces.map((piece) => (
        <i key={piece.index} className={piece.rain ? 'is-rain' : undefined} style={piece.style} />
      ))}
    </div>
  );
}

const BoltIcon = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M13.2 2 4.5 13.4h6.1L9.8 22l8.7-11.4h-6.1L13.2 2Z" />
  </svg>
);

const Ribbon = ({ text, reverse }: { text: string; reverse?: boolean }) => {
  const line = Array.from({ length: 8 }, () => text).join('  ✦  ');
  return (
    <div className={`sale-fx-ribbon${reverse ? ' is-reverse' : ''}`} aria-hidden="true">
      <div>
        <span>{line}&nbsp;&nbsp;✦&nbsp;&nbsp;</span>
        <span>{line}&nbsp;&nbsp;✦&nbsp;&nbsp;</span>
      </div>
    </div>
  );
};

const pad = (value: number) => String(value).padStart(2, '0');

function SaleCard({ event, onClose }: { event: SaleEvent; onClose: () => void }) {
  const t = useTranslations('saleSplash');
  const locale = useLocale();
  const percent = useCountUp(event.maximumPercent);
  const remaining = useRemaining(event.endsAt);
  const card = useRef<HTMLDivElement>(null);
  useEffect(() => card.current?.focus({ preventScroll: true }), []);
  const shown = event.products.slice(0, 3);
  const more = event.products.length - shown.length;
  const ribbonText = t('ribbon', { percent: event.maximumPercent });
  const units: [number, string][] = [
    ...(remaining.days > 0 ? ([[remaining.days, t('days')]] as [number, string][]) : []),
    [remaining.hours, t('hours')],
    [remaining.minutes, t('minutes')],
    [remaining.seconds, t('seconds')],
  ];

  return (
    <div className="sale-fx-card" ref={card} tabIndex={-1}>
      <button type="button" className="sale-fx-close" onClick={onClose} aria-label={t('close')}>
        <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
          <path d="M5 5l10 10M15 5L5 15" />
        </svg>
      </button>

      <div className="sale-fx-stage">
        <span className="sale-fx-rays" aria-hidden="true" />
        <span className="sale-fx-glow" aria-hidden="true" />
        <Ribbon text={ribbonText} />
        <Ribbon text={ribbonText} reverse />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="sale-fx-logo" src="/brand/logo-full.webp?v=20261213" alt="Model Universe" />
        <span className="sale-fx-mascot" aria-hidden="true" />
        <div className="sale-fx-hero">
          <span className="sale-fx-kicker">
            <BoltIcon />
            {t('kicker')}
          </span>
          <p className="sale-fx-upto">{t('upTo')}</p>
          <p className="sale-fx-percent" aria-label={`-${event.maximumPercent}%`}>
            <span className="sale-fx-minus">-</span>
            {percent}
            <span className="sale-fx-sign">%</span>
          </p>
        </div>
      </div>

      <div className="sale-fx-body">
        <h2 className="sale-fx-title" id="sale-fx-title">
          {event.title}
        </h2>
        {event.description && <p className="sale-fx-description">{event.description}</p>}

        {shown.length > 0 && (
          <ul className="sale-fx-products" data-count={shown.length}>
            {shown.map((product, index) => (
              <li key={product.id} style={{ '--i': index } as CSSProperties}>
                <Link href={productPath(product)} onClick={onClose} className="sale-fx-product">
                  <span className="sale-fx-product-image">
                    <ProductImage src={product.imageUrl} alt={product.name} sizes="120px" className="object-contain" />
                    <b className="sale-fx-tag">-{product.discountPercent}%</b>
                  </span>
                  <span className="sale-fx-product-name">{product.name}</span>
                  <span className="sale-fx-product-price">
                    <strong>{formatVND(product.salePrice, locale)}</strong>
                    <s>{formatVND(product.price, locale)}</s>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
        {more > 0 && <p className="sale-fx-more">{t('more', { count: more })}</p>}

        {remaining.left > 0 && (
          <div className="sale-fx-timer" role="timer" aria-label={t('endsIn')}>
            <span className="sale-fx-timer-label">{t('endsIn')}</span>
            <div className="sale-fx-timer-units">
              {units.map(([value, label]) => (
                <span key={label} className="sale-fx-unit">
                  <b key={value}>{pad(value)}</b>
                  <small>{label}</small>
                </span>
              ))}
            </div>
          </div>
        )}

        <div className="sale-fx-actions">
          <Link href={`/su-kien/${event.id}`} className="sale-fx-primary" onClick={onClose}>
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
}

// Mounted once in the store layout. When a sale event is running, the first visit of the day opens a full-screen
// announcement: the deepest discount slams in over spinning rays and crossing SALE ribbons, the best deals fan out
// with their sale prices, and a live countdown runs to the end of the event.
export default function SaleSplash() {
  const pathname = usePathname();
  const [event, setEvent] = useState<SaleEvent | null>(null);
  const [closing, setClosing] = useState(false);
  const checked = useRef(false);
  const blocked = HIDDEN_ON.some((pattern) => pattern.test(pathname));

  useEffect(() => {
    if (checked.current || blocked) return;
    checked.current = true;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const { data } = await Api.get('/sales', { silent: true });
        if (cancelled) return;
        const candidates = ((data?.events || []) as SaleEvent[])
          .filter((item) => item.products?.length && new Date(item.endsAt).getTime() > Date.now())
          .filter((item) => !seenToday(item.id))
          .sort((a, b) => b.maximumPercent - a.maximumPercent);
        const next = candidates[0];
        // Never stack on top of a reward celebration or another dialog.
        if (!next || document.querySelector('.reward-fx, [role="dialog"][aria-modal="true"]')) return;
        markSeen(next.id);
        setEvent(next);
      } catch {
        /* no announcement when the sales list cannot be read */
      }
    }, SHOW_AFTER_MS);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [blocked]);

  const close = useCallback(() => {
    setClosing(true);
    window.setTimeout(
      () => {
        setEvent(null);
        setClosing(false);
      },
      reducedMotion() ? 0 : 260,
    );
  }, []);

  useEffect(() => {
    if (!event) return;
    const release = lockPageScroll({ keepScrollbarGap: true });
    const onKey = (keyEvent: KeyboardEvent) => {
      if (keyEvent.key === 'Escape') close();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      release();
      window.removeEventListener('keydown', onKey);
    };
  }, [event, close]);

  if (!event) return null;
  return (
    <div
      className={`sale-fx${closing ? ' is-closing' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="sale-fx-title"
    >
      <div className="sale-fx-backdrop" onClick={close} />
      {!reducedMotion() && <Burst />}
      <SaleCard event={event} onClose={close} />
    </div>
  );
}
