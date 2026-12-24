'use client';

import { MEMBER_TIERS, POINT_UNIT_VND } from '@mu/domain';
import { cn } from '@mu/ui';
import { useTranslations } from 'next-intl';
import { useShopFormat } from '@/lib/use-shop-format';

const BPS_PER_PERCENT = 100;

/** What each tier gives, the one of the member marked. */
export const TierTable = ({ current }: { readonly current: string | undefined }) => {
  const t = useTranslations('promotions');
  const tTiers = useTranslations('tiers');
  const { locale, money } = useShopFormat();

  return (
    <div
      role="group"
      aria-label={t('tiersTitle')}
      tabIndex={0}
      className="relative overflow-x-auto rounded-panel border border-ivory-line bg-surface shadow-mu-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
    >
      <table className="w-full min-w-xl text-left text-sm">
        <thead className="border-b border-ivory-line text-muted">
          <tr>
            {(['tierColumn', 'rowPoints', 'rowSpend', 'rowRank'] as const).map((column) => (
              <th key={column} scope="col" className="px-4 py-3 font-medium">
                {t(column)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-ivory-line text-ink tabular-nums">
          {MEMBER_TIERS.map(({ name, points, benefit }) => (
            <tr key={name} className={cn(name === current && 'bg-brand-soft/60')}>
              <th scope="row" className="px-4 py-3 font-semibold text-navy-950">
                {tTiers(name)}
                {name === current ? (
                  <span className="block text-xs font-medium text-brand">{t('youAreHere')}</span>
                ) : null}
              </th>
              <td className="px-4 py-3">{points.toLocaleString(locale)}</td>
              <td className="px-4 py-3">{points > 0 ? money(points * POINT_UNIT_VND) : '—'}</td>
              <td className="px-4 py-3">
                {benefit === null
                  ? '—'
                  : t('rankCell', {
                      percent: (benefit.bps / BPS_PER_PERCENT).toLocaleString(locale),
                      cap: money(benefit.capVnd),
                    })}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};
