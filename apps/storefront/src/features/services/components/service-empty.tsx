'use client';

import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { LineIcon } from '@/components/line-icon';

/** In place of a list without a request. */
export const ServiceEmpty = ({ children }: { readonly children: ReactNode }) => {
  const t = useTranslations('experience');
  return (
    <div className="service-empty">
      <div className="service-empty-art" aria-hidden="true">
        <LineIcon name="box" size={34} />
      </div>
      <div>
        <h2>{t('emptyTitle')}</h2>
        <p>{children}</p>
      </div>
    </div>
  );
};
