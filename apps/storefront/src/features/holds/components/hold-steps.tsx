'use client';

import { holdSteps } from '@mu/domain';
import { useTranslations } from 'next-intl';
import { useShopFormat } from '@/lib/use-shop-format';

export interface IHoldStepsProps {
  readonly totalVnd: number;
}

/** How long each deposit keeps the model. */
export const HoldSteps = ({ totalVnd }: IHoldStepsProps) => {
  const t = useTranslations('holds');
  const { money } = useShopFormat();

  return (
    <div className="overflow-hidden rounded-card border border-ivory-line bg-surface">
      <table className="w-full text-sm">
        <caption className="px-4 py-3 text-left font-semibold text-ink">{t('stepsTitle')}</caption>
        <thead className="bg-paper text-left text-muted">
          <tr>
            <th scope="col" className="px-4 py-2 font-medium">
              {t('stepDeposit')}
            </th>
            <th scope="col" className="px-4 py-2 text-right font-medium">
              {t('stepDays')}
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-ivory-line text-ink">
          {holdSteps(totalVnd).map(({ fromPercent, days, depositVnd }) => (
            <tr key={fromPercent}>
              <td className="px-4 py-2.5 tabular-nums">
                <span className="font-semibold">{money(depositVnd)}</span>{' '}
                <span className="text-muted">({t('fromPercent', { percent: fromPercent })})</span>
              </td>
              <td className="px-4 py-2.5 text-right whitespace-nowrap">{t('days', { days })}</td>
            </tr>
          ))}
          <tr>
            <td className="px-4 py-2.5 font-semibold tabular-nums">{money(totalVnd)}</td>
            <td className="px-4 py-2.5 text-right">{t('paidUntilDelivery')}</td>
          </tr>
        </tbody>
      </table>
    </div>
  );
};
