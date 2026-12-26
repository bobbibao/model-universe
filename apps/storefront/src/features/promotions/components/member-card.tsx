import { MEMBER_TIERS, memberTier, POINT_UNIT_VND } from '@mu/domain';
import { useTranslations } from 'next-intl';
import { type ReactNode, useEffect, useState } from 'react';
import { PromoIcon } from '@/components/icons/promo-icon';
import { useCountUp } from '@/hooks/use-count-up';
import { useShopFormat } from '@/hooks/use-shop-format';
import type { MyPromotions } from '../utils/promotions';
import '@/features/loyalty/styles/tier-pass.css';

const BPS_PER_PERCENT = 100;
const LAST = MEMBER_TIERS.length - 1;

/** Every tier has the same part of the track; the last part is the share of the way to the next tier. */
const TierTrack = ({ level, within }: { readonly level: number; readonly within: number }) => {
  const t = useTranslations('member');
  const tTiers = useTranslations('tiers');
  const percent = ((level + within) / LAST) * 100;
  const [shown, setShown] = useState(0);
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      setShown(percent);
    });
    return () => {
      cancelAnimationFrame(frame);
    };
  }, [percent]);

  return (
    <div className="member-track" aria-label={t('progress')}>
      <div className="member-track-bar">
        <i style={{ width: `${String(shown)}%` }} />
      </div>
      <ol>
        {MEMBER_TIERS.map(({ name }, position) => (
          <li
            key={name}
            className={`${position <= level ? 'is-reached' : ''}${position === level ? ' is-current' : ''}`}
            style={{ left: `${String((position / LAST) * 100)}%` }}
          >
            <span className="member-track-dot" />
            <small>{tTiers(name)}</small>
          </li>
        ))}
      </ol>
    </div>
  );
};

const Perks = ({ lifetime }: { readonly lifetime: number }) => {
  const t = useTranslations('member');
  const { locale, money } = useShopFormat();
  const { benefit } = memberTier(lifetime);
  const percent = (bps: number): string => (bps / BPS_PER_PERCENT).toLocaleString(locale === 'en' ? 'en-GB' : 'vi-VN');
  const [, first] = MEMBER_TIERS;
  return (
    <ul className="member-perks">
      <li>
        <PromoIcon name="crown" size={16} />
        {benefit
          ? t('rankBenefit', { percent: percent(benefit.bps), cap: money(benefit.capVnd) })
          : t('noRank', { percent: percent(first.benefit.bps), points: first.points })}
      </li>
      <li>
        <PromoIcon name="coin" size={16} />
        {t('earning')}
      </li>
    </ul>
  );
};

export interface IMemberCardProps {
  readonly member: Pick<MyPromotions['member'], 'available' | 'lifetime' | 'tier' | 'nextTier'> &
    Partial<Pick<MyPromotions['member'], 'pending'>>;
  /** Without what the tier gives. */
  readonly isCompact?: boolean;
}

/** Where a member stands: the tier, the points to spend, and what is missing to the next tier. */
export const MemberCard = ({ member, isCompact = false }: IMemberCardProps) => {
  const t = useTranslations('member');
  const tTiers = useTranslations('tiers');
  const { locale, money } = useShopFormat();
  const { available, lifetime, tier, nextTier, pending } = member;
  const points = useCountUp(available);
  const count = (value: number): string => value.toLocaleString(locale === 'en' ? 'en-GB' : 'vi-VN');
  const level = Math.max(
    0,
    MEMBER_TIERS.findIndex(({ name }) => name === tier.name),
  );
  const missing = nextTier ? Math.max(0, nextTier.points - lifetime) : 0;
  const within = nextTier ? Math.min(1, (lifetime - tier.points) / (nextTier.points - tier.points)) : 1;

  return (
    <article
      className={`member-card tier-${tier.name.toLowerCase()}${isCompact ? ' is-compact' : ''}`}
      data-tier={tier.name}
      data-level={level}
    >
      <span className="tier-pass-art" aria-hidden="true" />
      <header className="member-card-head">
        <span className="member-medal" aria-hidden="true">
          <span className="tier-foil-logo" />
        </span>
        <span>
          <small>{t('tier')}</small>
          <strong>{tTiers(tier.name)}</strong>
        </span>
        <span className="member-points">
          <small>{t('available')}</small>
          <strong>{count(points)}</strong>
          <em>{t('pointsUse')}</em>
        </span>
      </header>
      <TierTrack level={level} within={within} />
      <p className="member-next">
        {nextTier ? (
          <>
            {t.rich('toNext', {
              points: count(missing),
              tier: tTiers(nextTier.name),
              b: (words: ReactNode) => <strong>{words}</strong>,
            })}{' '}
            <span>{t('spendHint', { amount: money(missing * POINT_UNIT_VND) })}</span>
          </>
        ) : (
          t('top')
        )}
      </p>
      {pending && pending.orders > 0 ? (
        <p className="member-pending">
          <PromoIcon name="clock" size={16} />
          {t('pending', { ...pending })}
        </p>
      ) : null}
      {isCompact ? null : <Perks lifetime={lifetime} />}
    </article>
  );
};
