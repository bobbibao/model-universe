'use client';

import { useTranslations } from 'next-intl';
import { AmountList } from '@/features/checkout/components/amount-list';
import { useShopFormat } from '@/lib/use-shop-format';
import type { Pawn } from '../trade-in';

const BASIS_POINTS_PER_PERCENT = 100;

/** The loan the shop offers, or that both sides signed. */
export const PawnTerms = ({ request: { terms, simulation } }: { readonly request: Pawn }) => {
  const t = useTranslations('tradeIn');
  const { locale, money } = useShopFormat();

  if (!terms) return null;
  const { appraisalVnd, principalVnd, termDays, policy, disposalAfterGrace: canDispose, contractText } = terms;
  const rate = (policy.dailyRateBasisPoints / BASIS_POINTS_PER_PERCENT).toLocaleString(locale);
  return (
    <div className="space-y-4">
      <AmountList
        rows={[
          { key: 'principal', label: t('pawn.principal'), value: <strong>{money(principalVnd)}</strong> },
          { key: 'appraisal', label: t('pawn.appraisal'), value: money(appraisalVnd) },
          { key: 'term', label: t('pawn.term'), value: t('pawn.days', { days: termDays }) },
          { key: 'rate', label: t('pawn.rate'), value: t('pawn.perDay', { rate }) },
          ...(simulation
            ? [
                {
                  key: 'interest',
                  label: t('pawn.interestAtEnd', { days: simulation.days }),
                  value: money(simulation.interestVnd),
                },
                { key: 'owed', label: t('pawn.owedAtEnd'), value: money(simulation.owedVnd) },
              ]
            : []),
        ]}
      />
      <div className="space-y-2 text-sm leading-6 text-muted">
        <p>{t(policy.calculation ? 'pawn.compoundNote' : 'pawn.asSignedNote')}</p>
        <p>{t('pawn.startNote')}</p>
        <p>{t(canDispose ? 'pawn.disposalAgreed' : 'pawn.disposalNotAgreed', { days: policy.graceDays })}</p>
      </div>
      <details className="text-sm">
        <summary className="min-h-11 cursor-pointer content-center font-semibold text-ink">
          {t('pawn.contract')}
        </summary>
        <p className="leading-6 wrap-anywhere whitespace-pre-line text-ink">{contractText}</p>
      </details>
    </div>
  );
};
