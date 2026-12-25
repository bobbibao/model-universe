'use client';

import { MEMBER_TIERS, POINT_UNIT_VND } from '@mu/domain';
import { useTranslations } from 'next-intl';
import { useShopFormat } from '@/lib/use-shop-format';

const BPS_PER_PERCENT = 100;

/** What each tier gives, the one of the member marked. */
export const TierTable = ({ current }: { readonly current: string | undefined }) => {
  const t = useTranslations('promotions');
  const tTiers = useTranslations('tiers');
  const { locale, money } = useShopFormat();
  const count = (value: number): string => value.toLocaleString(locale === 'en' ? 'en-GB' : 'vi-VN');
  const rows: readonly (readonly [title: string, cellOf: (tier: (typeof MEMBER_TIERS)[number]) => string])[] = [
    [t('rowPoints'), ({ points }) => count(points)],
    [t('rowSpend'), ({ points }) => (points > 0 ? money(points * POINT_UNIT_VND) : '—')],
    [
      t('rowRank'),
      ({ benefit }) =>
        benefit ? t('rankCell', { percent: count(benefit.bps / BPS_PER_PERCENT), cap: money(benefit.capVnd) }) : '—',
    ],
  ];

  return (
    <div className="tier-table-wrap" tabIndex={0}>
      <table className="tier-table">
        <thead>
          <tr>
            <th scope="col">{t('tierColumn')}</th>
            {MEMBER_TIERS.map(({ name }) => (
              <th
                key={name}
                scope="col"
                className={`tier-${name.toLowerCase()}${name === current ? ' is-current' : ''}`}
              >
                <span className="tier-chip">{tTiers(name)}</span>
                {name === current ? <small>{t('youAreHere')}</small> : null}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(([title, cellOf]) => (
            <tr key={title}>
              <th scope="row">{title}</th>
              {MEMBER_TIERS.map((tier) => (
                <td key={tier.name} className={tier.name === current ? 'is-current' : ''}>
                  {cellOf(tier)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};
