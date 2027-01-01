import { useTranslations } from 'next-intl';
import { useShopFormat } from '@/hooks/use-shop-format';
import type { PaymentPlan } from '../utils/checkout';

export interface IPaymentPlanPickerProps {
  readonly plan: PaymentPlan;
  readonly depositVnd: number;
  readonly totalVnd: number;
  /** Collected at the shop: the deposit holds the model and the rest is paid there. */
  readonly isInPerson: boolean;
  /** The amounts belong to a checkout that is open already. */
  readonly isLocked: boolean;
  readonly onChange: (plan: PaymentPlan) => void;
}

/** What the customer pays first: the deposit or everything. */
export const PaymentPlanPicker = ({
  plan,
  depositVnd,
  totalVnd,
  isInPerson,
  isLocked,
  onChange,
}: IPaymentPlanPickerProps) => {
  const t = useTranslations('checkout.payment');
  const { money } = useShopFormat();
  const options = [
    ['deposit', depositVnd, t(isInPerson ? 'depositHintInPerson' : 'depositHint')],
    ['full', totalVnd, t(isInPerson ? 'fullHintInPerson' : 'fullHint')],
  ] as const;

  return (
    <fieldset disabled={isLocked} className="payment-plan is-inline">
      <legend>{t('title')}</legend>
      {options.map(([option, amountVnd, hint]) => (
        <label key={option} className={`payment-plan-option${plan === option ? ' is-selected' : ''}`}>
          <input
            type="radio"
            name="payment-plan"
            checked={plan === option}
            onChange={() => {
              onChange(option);
            }}
          />
          <span>
            <strong>{`${t(option)} · ${money(amountVnd)}`}</strong>
            <small>{hint}</small>
          </span>
        </label>
      ))}
      <p className="payment-plan-note">
        {isLocked ? t('locked') : t(isInPerson ? 'noteInPerson' : 'note')}{' '}
        <strong>
          {t(!isInPerson && plan === 'deposit' && depositVnd < totalVnd ? 'codCancelPolicy' : 'cancelPolicy')}
        </strong>
      </p>
    </fieldset>
  );
};
