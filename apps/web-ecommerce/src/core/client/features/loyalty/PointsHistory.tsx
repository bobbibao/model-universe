'use client';

import { useLocale, useTranslations } from 'next-intl';
import Link from '@/i18n/navigation';
import { formatVND } from '@/shared/server/utils/utils';
import { LOYALTY_REWARDS } from '@/shared/loyalty-rules';
import { POINT_UNIT_VND } from '@/shared/voucher-stack';
import type { LoyaltyEntry } from '@/shared/types/loyalty';

const text = (value: unknown) => (typeof value === 'string' ? value : null);
const number = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) ? value : null);

// What one ledger line means, in words a customer and the staff both read: the title (where the points came from) and
// the detail (the order and the money behind it, the day of the check-in streak, the prize, the reward, the staff's
// reason). Points from a review or a completed profile are stored as `earn` with an `action` and are named as such.
export function useEntryText() {
  const t = useTranslations('loyalty.entry'),
    kinds = useTranslations('loyalty.kind'),
    missions = useTranslations('promotions.missions'),
    tiers = useTranslations('tiers'),
    locale = useLocale();
  const money = (value: number) => formatVND(value, locale);
  return (entry: LoyaltyEntry): { title: string; detail: string | null; orderId: number | null } => {
    const details = entry.details ?? {};
    const orderId = number(details.orderId);
    const action = text(details.action);
    const kindTitle = kinds.has(entry.kind) ? kinds(entry.kind) : entry.kind;
    switch (entry.kind) {
      case 'earn': {
        if (action === 'review_reward')
          return { title: t('reviewTitle'), detail: t(details.hasMedia ? 'reviewMedia' : 'review'), orderId: null };
        if (action === 'profile_completion') return { title: t('profileTitle'), detail: t('profile'), orderId: null };
        const eligible = number(details.eligibleVnd);
        if (orderId === null || eligible === null) return { title: kindTitle, detail: null, orderId };
        const legacy = text(details.ruleVersion) && details.ruleVersion !== 'v6.2' && text(details.tier);
        return {
          title: t('orderTitle', { order: `MU${orderId}` }),
          detail: legacy
            ? t('orderLegacy', { amount: money(eligible), tier: tiers(String(details.tier)) })
            : t('order', { amount: money(eligible), unit: money(POINT_UNIT_VND) }),
          orderId,
        };
      }
      case 'reverse': {
        const eligible = number(details.eligibleVnd);
        return {
          title: orderId ? t('reverseTitle', { order: `MU${orderId}` }) : kindTitle,
          detail: eligible !== null ? t('reverse', { amount: money(eligible) }) : null,
          orderId,
        };
      }
      case 'checkin': {
        const day = number(details.day);
        return { title: kindTitle, detail: day ? t('checkin', { day }) : null, orderId: null };
      }
      case 'wheel': {
        const prize = entry.reason.replace(/^[^:]*:\s*/, '');
        const code = text(details.couponCode);
        return {
          title: kindTitle,
          detail: code ? t('wheelCode', { prize, code }) : t('wheel', { prize }),
          orderId: null,
        };
      }
      case 'mission': {
        const mission = text(details.mission);
        return {
          title: kindTitle,
          detail: mission && missions.has(`${mission}.title`) ? missions(`${mission}.title`) : mission,
          orderId: null,
        };
      }
      case 'redeem': {
        const reward = LOYALTY_REWARDS.find((item) => item.key === text(details.rewardKey));
        return {
          title: kindTitle,
          detail: reward
            ? reward.kind === 'fixed'
              ? t('redeemFixed', { amount: money(reward.amount), minimum: money(reward.minOrderVnd) })
              : t('redeemPercent', { percent: reward.amount, cap: money(reward.maxDiscountVnd) })
            : t('redeemGift'),
          orderId: null,
        };
      }
      case 'historical': {
        const amount = number(details.recognizedVnd);
        return {
          title: kindTitle,
          detail: amount !== null ? t('historical', { amount: money(amount) }) : null,
          orderId: null,
        };
      }
      case 'spend':
      case 'restore':
        return { title: kindTitle, detail: orderId ? t('forOrder', { order: `MU${orderId}` }) : null, orderId };
      case 'adjust':
        return { title: kindTitle, detail: entry.reason || null, orderId: null };
      default:
        return { title: kindTitle, detail: null, orderId };
    }
  };
}

// The points history as a list: what each line was for and its detail, the date, and the signed change. The admin
// view links the order and shows whether the line counted towards the tier.
export default function PointsHistory({
  entries,
  admin = false,
  icon,
}: {
  entries: LoyaltyEntry[];
  admin?: boolean;
  icon?: (entry: LoyaltyEntry) => React.ReactNode;
}) {
  const t = useTranslations('loyalty.entry'),
    locale = useLocale();
  const describe = useEntryText();
  return (
    <ol className={`points-history${icon ? '' : ' is-plain'}`}>
      {entries.map((entry) => {
        const { title, detail, orderId } = describe(entry);
        return (
          <li key={entry.id}>
            {icon && (
              <span className={`points-history-icon${entry.balanceDelta < 0 ? ' is-out' : ''}`}>{icon(entry)}</span>
            )}
            <span className="points-history-copy">
              <strong>{title}</strong>
              {detail && <span className="points-history-detail">{detail}</span>}
              <small>
                {new Date(entry.createdAt).toLocaleString(locale)}
                {admin && orderId && (
                  <>
                    {' · '}
                    <Link className="underline underline-offset-2" href={`/admin/orders/${orderId}`}>
                      {t('openOrder')}
                    </Link>
                  </>
                )}
                {entry.lifetimeDelta === 0 && entry.balanceDelta > 0 && ` · ${t('notTier')}`}
              </small>
            </span>
            <b className={entry.balanceDelta < 0 ? 'is-out' : 'is-in'}>
              {entry.balanceDelta > 0 ? '+' : ''}
              {entry.balanceDelta.toLocaleString(locale)}
            </b>
          </li>
        );
      })}
    </ol>
  );
}
