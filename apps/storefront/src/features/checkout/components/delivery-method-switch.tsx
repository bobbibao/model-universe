'use client';

import { useTranslations } from 'next-intl';
import { LineIcon } from '@/components/line-icon';
import { DELIVERY_METHODS, type DeliveryMethod } from '../utils/checkout';

export interface IDeliveryMethodSwitchProps {
  readonly method: DeliveryMethod;
  readonly onChange: (method: DeliveryMethod) => void;
}

/** Brought by a carrier, or collected at the shop. */
export const DeliveryMethodSwitch = ({ method, onChange }: IDeliveryMethodSwitchProps) => {
  const t = useTranslations('fulfillment.method');
  return (
    <div className="fulfillment-switch" role="radiogroup" aria-label={t('title')}>
      {DELIVERY_METHODS.map((option) => (
        <label key={option} className={method === option ? 'is-selected' : ''} title={t(`${option}Hint`)}>
          <input
            type="radio"
            name="fulfillment-method"
            checked={method === option}
            onChange={() => {
              onChange(option);
            }}
          />
          <LineIcon name={option === 'COURIER_COD' ? 'truck' : 'users'} size={16} />
          {t(`${option}Short`)}
        </label>
      ))}
    </div>
  );
};
