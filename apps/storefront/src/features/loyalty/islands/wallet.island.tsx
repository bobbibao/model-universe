'use client';

import { Button, StatusBadge } from '@mu/ui';
import { useLocale, useTranslations } from 'next-intl';
import { isEnglish } from '@/i18n/config';
import { useCopy } from '@/lib/use-copy';
import { useShopFormat } from '@/lib/use-shop-format';
import { textIn, type WalletItem, walletStateOf } from '../membership';
import { GiftDeliveryIsland } from './gift-delivery.island';

const LOOK = {
  issued: 'active',
  expired: 'returned',
  reserved: 'pending',
  used: 'delivered',
  requested: 'confirmed',
  fulfilled: 'delivered',
} as const;

export interface IWalletIslandProps {
  readonly items: readonly WalletItem[];
  readonly onChange: () => Promise<void>;
}

/** The vouchers and gifts somebody has for their points. */
export const WalletIsland = ({ items, onChange }: IWalletIslandProps) => {
  const t = useTranslations('loyalty');
  const isInEnglish = isEnglish(useLocale());
  const { locale, money, date } = useShopFormat();
  const copy = useCopy();

  const valueOf = ({ coupon, rewardSnapshot }: WalletItem): string => {
    if (!coupon) {
      const named = textIn(rewardSnapshot, isInEnglish ? 'titleEn' : 'titleVi') ?? textIn(rewardSnapshot, 'name');
      return named ?? t('gift');
    }
    const { fixedAmountVnd, discountPercent, maxDiscountVnd } = coupon;
    return fixedAmountVnd
      ? t('rewardTitles.fixed', { value: money(fixedAmountVnd) })
      : t('percentUpTo', { percent: discountPercent, amount: money(maxDiscountVnd ?? 0) });
  };

  if (items.length === 0) return <p className="text-sm text-muted">{t('walletEmpty')}</p>;
  return (
    <ul className="divide-y divide-ivory-line">
      {items.map((item) => {
        const { id, coupon, pointsCost, giftProductId } = item;
        const state = walletStateOf(item, Date.now());
        return (
          <li key={id} className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3 py-4 first:pt-0 last:pb-0">
            <div className="min-w-0 text-sm leading-6">
              <p className="font-semibold wrap-anywhere text-navy-950">{valueOf(item)}</p>
              {coupon ? <p className="font-mono wrap-anywhere text-ink">{coupon.code}</p> : null}
              <p className="text-muted">
                {t('points', { points: pointsCost.toLocaleString(locale) })}
                {coupon?.minOrderVnd ? ` · ${t('minimumOrder', { amount: money(coupon.minOrderVnd) })}` : null}
                {coupon?.expirationDate ? ` · ${t('validUntil', { date: date(coupon.expirationDate) })}` : null}
              </p>
              {item.fulfillmentReference ? (
                <p className="wrap-anywhere text-muted">{t('giftSentAs', { code: item.fulfillmentReference })}</p>
              ) : null}
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <StatusBadge status={LOOK[state]} label={t(`walletStates.${state}`)} />
              {coupon && state === 'issued' ? (
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => {
                    copy(coupon.code, t('codeCopied'), t('copyFailed'));
                  }}
                >
                  {t('copyCode')}
                </Button>
              ) : null}
              {giftProductId !== null && state !== 'fulfilled' ? (
                <GiftDeliveryIsland gift={item} onSent={onChange} />
              ) : null}
            </div>
          </li>
        );
      })}
    </ul>
  );
};
