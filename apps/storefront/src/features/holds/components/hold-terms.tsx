import { useLocale } from 'next-intl';
import { isEnglish } from '@/i18n/config';

/** What the Vietnamese terms of each version say; the customer accepts the Vietnamese ones. */
const ENGLISH_TERMS: Readonly<Record<string, string>> = {
  'hold-deposit-2026-10-28':
    'The deposit is counted on the price of the goods after valid discounts, without the shipping or COD fee, which is not fixed yet. Below 20% no hold starts; from 20% to below 40%: 10 days; from 40% to below 50%: 15 days; from 50% to below 60%: 25 days; from 60% to below 70%: 30 days; from 70% to below 100%: 45 days; exactly 100%: paid in full. A hold starts only when a valid payment has arrived and the stock has been set aside; each day has 24 hours. A later deposit that reaches a higher step gives the days of that step, counted from the first start; within the same step the deadline stays. Money that arrives after the deadline, exceeds the price of the goods or finds no stock left is checked by the shop and does not restart the hold by itself. A cancellation, a wrong model, a delivery the shop cannot make or a dispute needs a decision by the shop; a deposit is never forfeited automatically. A refund is complete only when the bank confirms it. A deposit moves into a purchase order once at most; the shipping fee is agreed separately.',
};

export interface IHoldTermsProps {
  readonly version: string;
  /** Word for word, in Vietnamese. */
  readonly text: string;
}

export const HoldTerms = ({ version, text }: IHoldTermsProps) => {
  const translation = isEnglish(useLocale()) ? ENGLISH_TERMS[version] : undefined;
  return (
    <div className="flex flex-col gap-3 leading-6 text-muted">
      {translation ? (
        <>
          <p>{translation}</p>
          <p>This is a translation. The Vietnamese terms are the ones you accept:</p>
        </>
      ) : null}
      <p lang="vi">{text}</p>
    </div>
  );
};
