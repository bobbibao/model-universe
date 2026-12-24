'use client';

import { useLocale, useTranslations } from 'next-intl';
import type { Membership } from '@/features/loyalty/membership';

const POINT_FIELDS = ['available', 'lifetime', 'used', 'debt'] as const;

/** The tier and the points of a member. */
export const MembershipBody = ({ membership }: { readonly membership: Membership }) => {
  const t = useTranslations('membership');
  const tTiers = useTranslations('tiers');
  const locale = useLocale();
  const { balances, active: isActive } = membership;
  const { tier, nextTier } = balances;
  // The shop can add a tier before this page has a word for it.
  const tierName = (name: string): string => (tTiers.has(name) ? tTiers(name) : name);

  return (
    <>
      <p className="text-sm text-muted">
        {t('tier')}
        <strong className="block text-title-sm font-semibold text-navy-950">{tierName(tier.name)}</strong>
      </p>
      <dl className="mt-4 grid grid-cols-2 gap-4">
        {POINT_FIELDS.map((field) => (
          <div key={field}>
            <dt className="text-xs text-muted">{t(field)}</dt>
            <dd className="text-lg font-semibold text-ink tabular-nums">{balances[field].toLocaleString(locale)}</dd>
          </div>
        ))}
      </dl>
      {nextTier ? (
        <div className="mt-5">
          <progress
            aria-label={t('progress')}
            value={balances.lifetime}
            max={nextTier.points}
            className="block h-2 w-full appearance-none overflow-hidden rounded-full bg-ivory-line [&::-moz-progress-bar]:bg-brand [&::-webkit-progress-bar]:bg-ivory-line [&::-webkit-progress-value]:bg-brand"
          />
          <p className="mt-1.5 text-sm text-muted">
            {t('nextTier', {
              points: Math.max(0, nextTier.points - balances.lifetime).toLocaleString(locale),
              tier: tierName(nextTier.name),
            })}
          </p>
        </div>
      ) : null}
      {isActive ? null : <p className="mt-4 text-sm text-muted">{t('pending')}</p>}
    </>
  );
};
