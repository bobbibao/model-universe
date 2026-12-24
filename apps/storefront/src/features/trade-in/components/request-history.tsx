'use client';

import { Timeline } from '@mu/ui';
import { useTranslations } from 'next-intl';
import { useShopFormat } from '@/lib/use-shop-format';
import type { Buyback, Pawn } from '../trade-in';

/** The steps of a request. What staff wrote down for a step is for the shop. */
export const RequestHistory = ({ events }: { readonly events: Buyback['events'] | Pawn['events'] }) => {
  const t = useTranslations('tradeIn');
  const { time } = useShopFormat();

  return (
    <Timeline
      aria-label={t('history')}
      size="sm"
      items={events.map(({ id, action, createdAt }) => ({
        id: String(id),
        title: t.has(`events.${action}`) ? t(`events.${action}`) : t('events.other'),
        timestamp: time(createdAt),
        status: 'completed',
      }))}
    />
  );
};
