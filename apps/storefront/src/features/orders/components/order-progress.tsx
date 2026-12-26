import { useTranslations } from 'next-intl';
import type { CSSProperties } from 'react';
import { type Order, type Shipment, stepsOf } from '../utils/order';
import { useStepTime } from '../hooks/use-step-time';

const stepStyle = (index: number): CSSProperties & Readonly<Record<'--step', number>> => ({ '--step': index });

const classOf = (index: number, current: number): string => {
  if (index === current) return 'is-current';
  return index < current ? 'is-done' : '';
};

export interface IOrderProgressProps {
  readonly order: Order;
  readonly shipments: readonly Shipment[];
}

/** The way of the order as a line of steps, filled up to where it is now. */
export const OrderProgress = ({ order, shipments }: IOrderProgressProps) => {
  const t = useTranslations('purchases.progress');
  const { moment } = useStepTime();
  const steps = stepsOf(order, shipments);
  // Nobody wrote down some steps, but the order passed them on its way to a later one.
  const current = steps.findLastIndex(({ at }) => at !== null);
  return (
    <ol className={`order-progress${order.status === 'CANCELLED' ? ' is-cancelled' : ''}`} aria-label={t('label')}>
      {steps.map(({ key, at }, index) => (
        <li
          key={key}
          style={stepStyle(index)}
          className={classOf(index, current)}
          aria-current={index === current ? 'step' : undefined}
        >
          <span className="order-progress-dot" aria-hidden="true">
            {index > current ? index + 1 : key === 'cancelled' ? '×' : '✓'}
          </span>
          <strong>{t(key)}</strong>
          {at !== null && <small>{moment(at)}</small>}
        </li>
      ))}
    </ol>
  );
};
