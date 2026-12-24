'use client';

import { Tabs, useToast } from '@mu/ui';
import { useLocale, useTranslations } from 'next-intl';
import { ConfirmActionIsland } from '@/features/requests/islands/confirm-action.island';
import { isEnglish } from '@/i18n/config';
import { useRequestKey } from '@/lib/use-request-key';
import { useShopFormat } from '@/lib/use-shop-format';
import { answerOf, visitorApi } from '@/lib/visitor-api';
import type { Membership } from '../membership';

const KINDS = ['fixed', 'percent', 'gift'] as const;

interface IRewardChoice {
  readonly key: string;
  readonly kind: (typeof KINDS)[number];
  readonly points: number;
  readonly title: string;
  readonly text: string;
  readonly isAvailable: boolean;
}

export interface IRewardsIslandProps {
  readonly membership: Membership;
  readonly onRedeemed: () => Promise<void>;
}

/** What points buy: vouchers, and gifts from the stock of the shop. */
export const RewardsIsland = ({ membership, onRedeemed }: IRewardsIslandProps) => {
  const t = useTranslations('loyalty');
  const isInEnglish = isEnglish(useLocale());
  const { locale, money } = useShopFormat();
  const { notify } = useToast();
  const keyOf = useRequestKey();
  const { balances, rewards, gifts, active: isOpen } = membership;

  const choices: readonly IRewardChoice[] = [
    ...rewards.map(({ key, kind, points, amount, minOrderVnd, maxDiscountVnd }) => ({
      ...{ key, kind, points, isAvailable: true },
      title: t(`rewardTitles.${kind}`, { value: kind === 'fixed' ? money(amount) : amount }),
      text:
        minOrderVnd > 0
          ? t('minimumOrder', { amount: money(minOrderVnd) })
          : t('atMost', { amount: money(maxDiscountVnd) }),
    })),
    ...gifts.map(({ id, pointsCost, titleVi, titleEn, available }) => ({
      ...{ key: `gift-${String(id)}`, kind: 'gift' as const, points: pointsCost, isAvailable: available },
      ...{ title: isInEnglish ? titleEn : titleVi, text: t('giftNote') },
    })),
  ];

  const redeem = async ({ key, kind }: IRewardChoice): Promise<void> => {
    const body = { rewardKey: key, requestKey: keyOf(key) };
    await answerOf(visitorApi().POST('/api/v1/loyalty/redeem', { body }));
    // The same reward once more is a new wish.
    keyOf(null);
    notify({ tone: 'success', title: t(kind === 'gift' ? 'giftRedeemed' : 'voucherRedeemed') });
    await onRedeemed();
  };

  return (
    <Tabs
      variant="pill"
      defaultValue="fixed"
      listLabel={t('rewardKinds')}
      items={KINDS.map((kind) => {
        const shown = choices.filter((choice) => choice.kind === kind);
        return {
          value: kind,
          label: t(`kindsOfReward.${kind}`),
          content:
            shown.length === 0 ? (
              <p className="text-sm text-muted">{t('noGifts')}</p>
            ) : (
              <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {shown.map((choice) => {
                  const missing = Math.max(0, choice.points - balances.available);
                  const points = choice.points.toLocaleString(locale);
                  return (
                    <li key={choice.key} className="flex flex-col rounded-card border border-ivory-line p-4">
                      <p className="text-sm font-semibold text-brand tabular-nums">{t('points', { points })}</p>
                      <h3 className="mt-1 font-semibold wrap-anywhere text-navy-950">{choice.title}</h3>
                      <div className="mt-1 mb-4 grow text-sm leading-6 text-muted">
                        <p>{choice.text}</p>
                        {missing > 0 ? <p>{t('pointsMissing', { points: missing.toLocaleString(locale) })}</p> : null}
                      </div>
                      <ConfirmActionIsland
                        label={t(choice.isAvailable ? 'redeem' : 'soldOut')}
                        title={t('redeemTitle', { reward: choice.title })}
                        description={t('redeemNote', { points })}
                        isDisabled={!isOpen || !choice.isAvailable || missing > 0}
                        onSend={() => redeem(choice)}
                      />
                    </li>
                  );
                })}
              </ul>
            ),
        };
      })}
    />
  );
};
