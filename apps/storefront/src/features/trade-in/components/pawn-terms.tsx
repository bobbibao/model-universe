'use client';

import { useTranslations } from 'next-intl';
import { useShopFormat } from '@/lib/use-shop-format';
import type { Pawn } from '../utils/trade-in';

export type PawnTerms = NonNullable<Pawn['terms']>;

/** `0.3%` of a rate in hundredths of a percent. */
export const usePercent = (): ((basisPoints: number) => string) => {
  const { locale } = useShopFormat();
  return (basisPoints) => `${(basisPoints / 100).toLocaleString(locale)}%`;
};

/** What the customer agrees to, or agreed to. */
export const PawnTermsCard = ({ terms, simulation }: { readonly terms: PawnTerms } & Pick<Pawn, 'simulation'>) => {
  const t = useTranslations('pawn');
  const tPolicy = useTranslations('policy');
  const { money } = useShopFormat();
  const percent = usePercent();
  const { appraisalVnd, contractText, disposalAfterGrace: isDisposalAgreed, policy, principalVnd, termDays } = terms;
  const facts = [
    { label: t('customerAppraisal'), value: money(appraisalVnd) },
    { label: t('customerPrincipal'), value: money(principalVnd), className: 'text-xl font-bold' },
    { label: t('dailyRate'), value: percent(policy.dailyRateBasisPoints) },
    { label: t('customerTermDays'), value: termDays },
    { label: t('forecast'), value: money(simulation?.interestVnd ?? 0) },
    { label: tPolicy('fields.graceDays'), value: policy.graceDays },
  ];
  return (
    <div className="space-y-4 rounded-lg border border-slate-200 p-4">
      <h3 className="text-xl font-bold">{t('terms')}</h3>
      <dl className="grid gap-3 sm:grid-cols-2">
        {facts.map(({ label, value, className }) => (
          <div key={label}>
            <dt className="mu-note">{label}</dt>
            <dd className={className}>{value}</dd>
          </div>
        ))}
      </dl>
      <p className="mu-note">
        {tPolicy(`values.${policy.dayCount}`)} · {tPolicy(`values.${policy.rounding}`)}
      </p>
      <p className="mu-note">{tPolicy(`values.${policy.interestStopEvent}`)}</p>
      <p className="whitespace-pre-line">{contractText}</p>
      <p className="mu-note">{t(isDisposalAgreed ? 'disposalAgreed' : 'disposalNotAgreed')}</p>
      <p className="mu-note">{t('startNote')}</p>
    </div>
  );
};
