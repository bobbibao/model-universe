'use client';

import { useTranslations } from 'next-intl';
import { type ReactNode, useEffect, useRef } from 'react';
import { scrollBehavior } from '../utils/scroll-behavior';

export interface IRequestPanelProps {
  /** Another number brings the step into view again. */
  readonly revision: number;
  readonly onClose: () => void;
  readonly children: ReactNode;
}

/** The step with the photos, below the prices: it comes into view when it opens. */
export const RequestPanel = ({ revision, onClose, children }: IRequestPanelProps) => {
  const t = useTranslations('buyback');
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      root.current?.scrollIntoView({ behavior: scrollBehavior(), block: 'start' });
    });
    return () => {
      cancelAnimationFrame(frame);
    };
  }, [revision]);

  return (
    <div ref={root} className="service-request-panel" role="region" aria-label={t('requestTitle')}>
      <div className="service-request-panel-head">
        <h2>{t('requestTitle')}</h2>
        <button type="button" className="text-sm underline max-[640px]:min-h-11 max-[640px]:px-2" onClick={onClose}>
          {t('requestClose')}
        </button>
      </div>
      {children}
    </div>
  );
};
