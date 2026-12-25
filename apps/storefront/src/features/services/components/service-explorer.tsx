'use client';

import { useTranslations } from 'next-intl';
import { type CSSProperties, type KeyboardEvent, useEffect, useRef, useState } from 'react';
import { ContactIcon } from '@/components/icons/contact-icon';
import { LineIcon } from '@/components/icons/line-icon';
import { Link } from '@/i18n/navigation';
import { CONTACT } from '@/lib/shop/contact';
import { COLLECTOR_SERVICES, type GuideServiceKey, SERVICE_FACTS } from '../utils/services';
import { useServiceFact } from '../hooks/use-service-fact';

const KEYS = COLLECTOR_SERVICES.map(({ key }) => key);
const STEPS = [1, 2, 3, 4] as const;
const TRUST = ['trustRules', 'trustTracking', 'trustMoney'] as const;
const CTA = {
  sell: 'ctaSell',
  trade: 'ctaTrade',
  pawn: 'ctaPawn',
  partner: 'ctaPartner',
  reserve: 'ctaReserve',
} as const satisfies Record<GuideServiceKey, string>;
/** The number a service is chosen for; the others lead with their key fact. */
const FIGURES: Partial<
  Record<GuideServiceKey, { readonly value: string; readonly label: 'statSell' | 'statPawn' | 'statHold' }>
> = {
  sell: { value: `${String(SERVICE_FACTS.sellMaxPercent)}%`, label: 'statSell' },
  pawn: { value: `${String(SERVICE_FACTS.pawnPercent)}%`, label: 'statPawn' },
  reserve: {
    value: `${String(SERVICE_FACTS.holdMinDays)}–${String(SERVICE_FACTS.holdMaxDays)}`,
    label: 'statHold',
  },
};
const NUMBERS = {
  percent: SERVICE_FACTS.holdMinPercent,
  minDays: SERVICE_FACTS.holdMinDays,
  maxDays: SERVICE_FACTS.holdMaxDays,
};
const order = (index: number): CSSProperties => ({ '--i': index }) as CSSProperties;

/** On a phone the tiles scroll sideways: the chosen one comes to the middle of its row, the page stays where it is. */
const centreTile = (row: HTMLElement | null, key: GuideServiceKey): void => {
  const tile = document.getElementById(`svc-tab-${key}`);
  if (!row || !tile || row.scrollWidth <= row.clientWidth) return;
  const isStill = globalThis.matchMedia('(prefers-reduced-motion: reduce)').matches;
  row.scrollTo({
    left: tile.offsetLeft - (row.clientWidth - tile.offsetWidth) / 2,
    behavior: isStill ? 'auto' : 'smooth',
  });
};

/**
 * Every service one click away: tiles choose it, the card under them shows it. All cards share one grid cell, so the
 * page keeps its height. The choice follows the hash of the address (#sell, #pawn...), so a link can open a service.
 */
export const ServiceExplorer = () => {
  const t = useTranslations('experience');
  const g = useTranslations('serviceGuide');
  const fact = useServiceFact();
  const [active, setActive] = useState<GuideServiceKey>('sell');
  const [hasMoved, setHasMoved] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const row = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const wanted = KEYS.find((key) => `#${key}` === globalThis.location.hash);
    if (!wanted) return;
    setActive(wanted);
    centreTile(row.current, wanted);
    root.current?.scrollIntoView({ block: 'start' });
  }, []);

  const choose = (key: GuideServiceKey): void => {
    setActive(key);
    setHasMoved(true);
    globalThis.history.replaceState(globalThis.history.state, '', `#${key}`);
    centreTile(row.current, key);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>): void => {
    const index = KEYS.indexOf(active);
    const target = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: KEYS.length - 1 }[event.key];
    const key = target === undefined ? undefined : KEYS[(target + KEYS.length) % KEYS.length];
    if (!key) return;
    event.preventDefault();
    choose(key);
    document.getElementById(`svc-tab-${key}`)?.focus();
  };

  return (
    <div className="svc-explorer" ref={root} data-moved={hasMoved || undefined}>
      <div className="svc-picker" role="tablist" aria-label={t('hubTitle')} ref={row}>
        {COLLECTOR_SERVICES.map(({ key, iconName }) => (
          <button
            key={key}
            id={`svc-tab-${key}`}
            type="button"
            role="tab"
            aria-selected={key === active}
            aria-controls={`svc-panel-${key}`}
            tabIndex={key === active ? 0 : -1}
            className="svc-tile"
            onClick={() => {
              choose(key);
            }}
            onKeyDown={onKeyDown}
          >
            <span className="svc-tile-icon" aria-hidden="true">
              <LineIcon name={iconName} size={20} />
            </span>
            <span className="svc-tile-name">{t(`serviceNames.${key}`)}</span>
            <span className="svc-tile-fact">{fact(key)}</span>
          </button>
        ))}
      </div>

      <div className="svc-stage">
        {COLLECTOR_SERVICES.map(({ key, route }) => {
          const figure = FIGURES[key];
          return (
            <div
              key={key}
              id={`svc-panel-${key}`}
              role="tabpanel"
              aria-labelledby={`svc-tab-${key}`}
              className="svc-panel"
              data-active={key === active}
              inert={key !== active}
            >
              <div className="svc-main">
                <h3 className="svc-in" style={order(0)}>
                  {t(`serviceNames.${key}`)}
                </h3>
                <p className="svc-summary svc-in" style={order(1)}>
                  {t(`serviceSummary.${key}`)}
                </p>
                <h4 className="svc-label">{g('guestTitle')}</h4>
                <ol className="svc-steps">
                  {STEPS.map((step) => (
                    <li key={step} className="svc-in" style={order(step + 1)}>
                      <span className="svc-step-num" aria-hidden="true">
                        {step}
                      </span>
                      <span>{g(`${key}Step${step}`, NUMBERS)}</span>
                    </li>
                  ))}
                </ol>
                <div className="svc-actions">
                  <Link href={route} className="svx-button is-primary">
                    {g(CTA[key])}
                    <LineIcon name="arrow" size={18} />
                  </Link>
                  <a className="svx-button is-outline" href={CONTACT.zalo} target="_blank" rel="noopener noreferrer">
                    <ContactIcon name="zalo" size={22} />
                    {g('guestZalo')}
                  </a>
                </div>
              </div>
              <aside className="svc-aside">
                <div className="svc-card">
                  {figure ? (
                    <p className="svc-figure svc-in" style={order(1)}>
                      <strong>{figure.value}</strong>
                      <span>{g(figure.label)}</span>
                    </p>
                  ) : (
                    <p className="svc-statement svc-in" style={order(1)}>
                      {fact(key)}
                    </p>
                  )}
                  <p className="svc-promise svc-in" style={order(2)}>
                    <LineIcon name="check" size={18} />
                    {g(`${key}Fact2`)}
                  </p>
                </div>
                <div className="svc-trust">
                  <h4>{g('trustTitle')}</h4>
                  <ul>
                    {TRUST.map((rule) => (
                      <li key={rule}>
                        <LineIcon name="check" size={16} />
                        {g(rule)}
                      </li>
                    ))}
                  </ul>
                </div>
              </aside>
            </div>
          );
        })}
      </div>
    </div>
  );
};
