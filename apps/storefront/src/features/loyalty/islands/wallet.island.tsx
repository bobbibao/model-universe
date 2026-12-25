'use client';

import { useLocale, useTranslations } from 'next-intl';
import { PromoIcon } from '@/components/promo-icon';
import { isEnglish } from '@/i18n/config';
import { useCopy } from '@/lib/use-copy';
import { useShopFormat } from '@/lib/use-shop-format';
import { textIn, type WalletItem, walletStateOf } from '../membership';
import { GiftDeliveryIsland } from './gift-delivery.island';

export interface IWalletIslandProps {
  readonly items: readonly WalletItem[];
  readonly onChange: () => Promise<void>;
}

/** The vouchers and gifts somebody has for their points, matching today's membership-wallet layout. */
export const WalletIsland = ({ items, onChange }: IWalletIslandProps) => {
  const t = useTranslations('loyalty');
  const isInEnglish = isEnglish(useLocale());
  const { money, date } = useShopFormat();
  const copy = useCopy();

  return (
    <section className="membership-block">
      <header className="promo-section-head">
        <div>
          <h2>{t('wallet')}</h2>
        </div>
      </header>
      {items.length === 0 ? <p className="promo-empty">{t('walletEmpty')}</p> : null}
      <div className="membership-wallet">
        {items.map((item) => {
          const { id, coupon, pointsCost, giftProductId, rewardSnapshot } = item;
          const state = walletStateOf(item, Date.now());
          const giftName =
            textIn(rewardSnapshot, isInEnglish ? 'titleEn' : 'titleVi') ?? textIn(rewardSnapshot, 'name') ?? '';
          return (
            <article key={id} className="membership-wallet-item">
              <PromoIcon name={giftProductId !== null ? 'gift' : 'ticket'} />
              <span>
                {coupon ? (
                  <b className="membership-wallet-value">
                    {coupon.fixedAmountVnd
                      ? t('walletFixed', { amount: money(coupon.fixedAmountVnd) })
                      : t('walletPercent', {
                          percent: coupon.discountPercent ?? 0,
                          cap: money(coupon.maxDiscountVnd ?? 0),
                        })}
                    {(coupon.minOrderVnd ?? 0) > 0
                      ? ` · ${t('walletMinimum', { amount: money(coupon.minOrderVnd ?? 0) })}`
                      : null}
                  </b>
                ) : null}
                <strong className="break-all">{coupon?.code ?? giftName}</strong>
                <small>
                  {t('points', { points: pointsCost })} · {t(`status.${state}`)}
                  {coupon?.expirationDate ? ` · ${t('validUntil', { date: date(coupon.expirationDate) })}` : null}
                </small>
              </span>
              {coupon && state === 'issued' ? (
                <button
                  type="button"
                  className="promo-button is-ghost"
                  onClick={() => {
                    copy(coupon.code, t('codeCopied'), t('copyFailed'));
                  }}
                >
                  {t('copyCode')}
                </button>
              ) : null}
              {giftProductId !== null && state !== 'fulfilled' ? (
                <GiftDeliveryIsland gift={item} onSent={onChange} />
              ) : null}
            </article>
          );
        })}
      </div>
    </section>
  );
};
