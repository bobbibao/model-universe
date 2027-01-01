import { useLocale, useTranslations } from 'next-intl';
import { PromoIcon } from '@/components/icons/promo-icon';
import { isEnglish } from '@/i18n/config';
import { useShopFormat } from '@/hooks/use-shop-format';
import { textIn, type WalletItem, walletStateOf } from '../utils/membership';

type Coupon = NonNullable<WalletItem['coupon']>;

export interface IWalletProps {
  readonly items: readonly WalletItem[];
  /** Asks where this gift goes. */
  readonly onGift: (gift: WalletItem) => void;
}

/** The vouchers and gifts somebody has for their points, matching today's membership-wallet layout. */
export const Wallet = ({ items, onGift }: IWalletProps) => {
  const t = useTranslations('loyalty');
  const isInEnglish = isEnglish(useLocale());
  const { money, date } = useShopFormat();
  const worthOf = ({ maxShippingVnd, fixedAmountVnd, discountPercent, maxDiscountVnd }: Coupon): string => {
    if (maxShippingVnd !== null) return t('walletFreeship', { amount: money(maxShippingVnd) });
    if (fixedAmountVnd > 0) return t('walletFixed', { amount: money(fixedAmountVnd) });
    return t('walletPercent', { percent: discountPercent, cap: money(maxDiscountVnd ?? 0) });
  };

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
                    {worthOf(coupon)}
                    {coupon.minOrderVnd > 0 ? ` · ${t('walletMinimum', { amount: money(coupon.minOrderVnd) })}` : null}
                  </b>
                ) : null}
                <strong className="break-all">{coupon?.code ?? giftName}</strong>
                <small>
                  {t('points', { points: pointsCost })} · {t(`status.${state}`)}
                  {coupon?.expirationDate ? ` · ${t('validUntil', { date: date(coupon.expirationDate) })}` : null}
                </small>
              </span>
              {giftProductId !== null && state !== 'fulfilled' ? (
                <button
                  type="button"
                  className="promo-button is-ghost"
                  onClick={() => {
                    onGift(item);
                  }}
                >
                  {t(state === 'requested' ? 'editGiftDelivery' : 'requestGift')}
                </button>
              ) : null}
            </article>
          );
        })}
      </div>
    </section>
  );
};
