'use client';

import { Button } from '@mu/ui';
import { useTranslations } from 'next-intl';
import { type ReactNode, useEffect, useRef, useState } from 'react';

export interface IBuyBarIslandProps {
  readonly name: string;
  readonly summary: string;
  readonly isInStock: boolean;
  /** Where the product is bought, or where to ask for news of it. */
  readonly children: ReactNode;
}

/** Once the way to buy is out of sight, a bar at the foot of the window leads back to it. */
export const BuyBarIsland = ({ name, summary, isInStock, children }: IBuyBarIslandProps) => {
  const t = useTranslations('product');
  const purchase = useRef<HTMLDivElement>(null);
  const [isInView, setIsInView] = useState(true);

  useEffect(() => {
    if (!purchase.current) return undefined;
    const observer = new IntersectionObserver((entries) => {
      setIsInView(entries.at(-1)?.isIntersecting ?? true);
    });
    observer.observe(purchase.current);
    return () => {
      observer.disconnect();
    };
  }, []);

  const goBack = (): void => {
    const isStill = matchMedia('(prefers-reduced-motion: reduce)').matches;
    purchase.current?.scrollIntoView({ behavior: isStill ? 'instant' : 'smooth', block: 'center' });
    purchase.current?.focus({ preventScroll: true });
  };

  return (
    <>
      <div ref={purchase} tabIndex={-1} role="group" aria-label={t('purchase')} className="space-y-3 outline-none">
        {children}
      </div>
      {isInView ? null : (
        <aside
          aria-label={t('purchase')}
          className="fixed right-20 bottom-22 left-4 z-30 flex items-center justify-between gap-3 rounded-panel border border-ivory-line bg-surface p-2 pl-4 shadow-mu-md lg:inset-x-0 lg:bottom-6 lg:mx-auto lg:w-full lg:max-w-3xl lg:p-3 lg:pl-5"
        >
          <p className="min-w-0 text-xs text-muted">
            <strong className="block truncate text-sm font-semibold text-navy-950">{name}</strong>
            <span className="block truncate">{summary}</span>
          </p>
          <Button type="button" size="sm" className="shrink-0" onClick={goBack}>
            {t(isInStock ? 'chooseAndBuy' : 'tellMe')}
          </Button>
        </aside>
      )}
    </>
  );
};
