'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { Carousel } from '@/components/carousel';
import { PromoIcon } from '@/components/promo-icon';
import { useToast } from '@/components/toast';
import { useAccountProblem } from '@/features/account/use-account-problem';
import { isEnglish } from '@/i18n/config';
import { useRequestKey } from '@/lib/use-request-key';
import { useShopFormat } from '@/lib/use-shop-format';
import { answerOf, visitorApi } from '@/lib/visitor-api';
import type { Membership } from '../membership';

const KINDS = ['fixed', 'percent', 'gift'] as const;
type RewardKind = (typeof KINDS)[number];

interface IRewardChoice {
  readonly key: string;
  readonly kind: RewardKind;
  readonly points: number;
  readonly title: string;
  readonly text: string;
  readonly isAvailable: boolean;
}

export interface IRewardsIslandProps {
  readonly membership: Membership;
  readonly onRedeemed: () => Promise<void>;
}

/** What points buy: vouchers and physical gifts, styled with today's reward-carousel and reward-card classes. */
export const RewardsIsland = ({ membership, onRedeemed }: IRewardsIslandProps) => {
  const t = useTranslations('loyalty');
  const isInEnglish = isEnglish(useLocale());
  const { locale, money } = useShopFormat();
  const { notify } = useToast();
  const problemText = useAccountProblem();
  const withKey = useRequestKey();
  const [rewardKind, setRewardKind] = useState<RewardKind>('fixed');
  const [isBusy, setIsBusy] = useState(false);
  const [problem, setProblem] = useState<string>();
  const { balances, rewards, gifts, active: isOpen } = membership;

  const choices: readonly IRewardChoice[] = [
    ...rewards
      .filter((reward) => reward.kind === rewardKind)
      .map(({ key, kind, points, amount, minOrderVnd, maxDiscountVnd }) => ({
        key,
        kind,
        points,
        title: kind === 'fixed' ? money(amount) : `${String(amount)}%`,
        text:
          minOrderVnd > 0
            ? t('minimum', { amount: money(minOrderVnd) })
            : t('cap', { amount: money(maxDiscountVnd) }),
        isAvailable: true,
      })),
    ...(rewardKind === 'gift'
      ? gifts.map(({ id, pointsCost, titleVi, titleEn, available }) => ({
          key: `gift-${String(id)}`,
          kind: 'gift' as const,
          points: pointsCost,
          title: isInEnglish ? titleEn : titleVi,
          text: t('realGift'),
          isAvailable: available,
        }))
      : []),
  ];

  const redeem = async ({ key, kind }: IRewardChoice): Promise<void> => {
    if (isBusy) return;
    setIsBusy(true);
    setProblem(undefined);
    try {
      await withKey(key, (requestKey) =>
        answerOf(visitorApi().POST('/api/v1/loyalty/redeem', { body: { rewardKey: key, requestKey } })),
      );
      notify({ tone: 'success', title: t(kind === 'gift' ? 'redeemedGift' : 'redeemedVoucher') });
      await onRedeemed();
    } catch (error) {
      setProblem(problemText(error));
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <section className="membership-block">
      <header className="promo-section-head">
        <div>
          <h2>{t('rewards')}</h2>
          <p>{t('redemptionNote')}</p>
        </div>
        <div className="promo-segments" role="tablist" aria-label={t('rewardTypes')}>
          {KINDS.map((kind) => (
            <button
              key={kind}
              type="button"
              role="tab"
              aria-selected={rewardKind === kind}
              className={rewardKind === kind ? 'is-active' : ''}
              onClick={() => {
                setRewardKind(kind);
              }}
            >
              {t(`rewardType.${kind}`)}
            </button>
          ))}
        </div>
      </header>
      {problem === undefined ? null : (
        <p role="alert" className="membership-notice">
          {problem}
        </p>
      )}
      {rewardKind === 'gift' && gifts.length === 0 ? <p className="promo-empty">{t('noGifts')}</p> : null}
      <Carousel label={t('rewards')} className="reward-carousel" hasDots={false} key={rewardKind}>
        {choices.map((reward) => {
          const missing = Math.max(0, reward.points - balances.available);
          return (
            <article key={reward.key} className={`reward-card${missing ? '' : ' is-ready'}`}>
              <span className="reward-points">
                <PromoIcon name="coin" size={14} />
                {t('points', { points: reward.points })}
              </span>
              <h3>{reward.title}</h3>
              <p>{reward.text}</p>
              <span className="reward-meter">
                <i style={{ width: `${String(Math.min(100, (balances.available / reward.points) * 100))}%` }} />
              </span>
              <small>{missing ? t('rewardsNeed', { points: missing.toLocaleString(locale) }) : ' '}</small>
              <button
                type="button"
                className="promo-button"
                disabled={isBusy || !isOpen || !reward.isAvailable || missing > 0}
                onClick={() => {
                  void redeem(reward);
                }}
              >
                {t(reward.isAvailable ? 'redeem' : 'giftUnavailable')}
              </button>
            </article>
          );
        })}
      </Carousel>
    </section>
  );
};
