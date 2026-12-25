'use client';

import { useCountdown } from '@mu/ui';
import { useTranslations } from 'next-intl';
import type { SaleEvent } from '../utils/data';

export interface ISaleClockProps {
  readonly event: Pick<SaleEvent, 'status' | 'startsAt' | 'endsAt'>;
}

/** The time until a sale starts, or until it ends. */
export const SaleClock = ({ event: { status, startsAt, endsAt } }: ISaleClockProps) => {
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
