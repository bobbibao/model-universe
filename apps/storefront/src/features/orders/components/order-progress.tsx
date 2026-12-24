'use client';

import { Timeline, type TimelineItemStatus } from '@mu/ui';
import { useTranslations } from 'next-intl';
import { useShopFormat } from '@/lib/use-shop-format';
import { type Order, type Shipment, stepsOf } from '../order';

export interface IOrderProgressProps {
  readonly order: Order;
  readonly shipments: readonly Shipment[];
}

export const OrderProgress = ({ order, shipments }: IOrderProgressProps) => {
  const t = useTranslations('orders');
  const { time } = useShopFormat();
  const steps = stepsOf(order, shipments);
  const next = steps.findIndex(({ isDone }) => !isDone);

  const statusOf = (key: (typeof steps)[number]['key'], index: number): TimelineItemStatus => {
    if (key === 'cancelled') return 'danger';
    if (steps[index]?.isDone) return 'completed';
    return index === next ? 'current' : 'upcoming';
  };

  return (
    <Timeline
      aria-label={t('progressLabel')}
      orientation="horizontal"
      size="sm"
      items={steps.map(({ key, at }, index) => ({
        id: key,
        title: t(`progress.${key}`),
        timestamp: at === null ? undefined : time(at),
        status: statusOf(key, index),
      }))}
    />
  );
};
