'use client';

import { useTranslations } from 'next-intl';
import { type ReactNode, useState } from 'react';

const TABS = [
  { key: 'services', label: 'tabServices' },
  { key: 'history', label: 'tabHistory' },
  { key: 'faq', label: 'tabFaq' },
] as const;
type Tab = (typeof TABS)[number]['key'];

export interface IServicesTabsProps extends Readonly<Record<Tab, ReactNode>> {
  /** Which tab a link asks for: `history` or `faq`. */
  readonly initialTab?: string | undefined;
}

export const ServicesTabs = ({ initialTab, ...panels }: IServicesTabsProps) => {
  const t = useTranslations('serviceGuide');
  const title = useTranslations('services')('title');
  const [active, setActive] = useState<Tab>(TABS.find(({ key }) => key === initialTab)?.key ?? 'services');

  const choose = (key: Tab): void => {
    setActive(key);
    const url = new URL(globalThis.location.href);
    if (key === 'services') url.searchParams.delete('tab');
    else {
      url.searchParams.set('tab', key);
      url.hash = '';
    }
    globalThis.history.replaceState(globalThis.history.state, '', `${url.pathname}${url.search}${url.hash}`);
  };

  return (
    <div className="mu-wrap store-workspace sv-body">
      <nav className="sg-tabs" aria-label={title}>
        {TABS.map(({ key, label }) => (
          <button
            key={key}
            type="button"
            aria-pressed={active === key}
            onClick={() => {
              choose(key);
            }}
          >
            {t(label)}
          </button>
        ))}
      </nav>
      {active === 'services' ? panels.services : <div className="pt-2">{panels[active]}</div>}
    </div>
  );
};
