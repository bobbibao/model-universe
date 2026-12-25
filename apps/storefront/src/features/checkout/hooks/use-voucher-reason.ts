'use client';

import { useTranslations } from 'next-intl';
import type { TermKey } from '@/features/promotions/components/voucher-terms-list';
import { useShopFormat } from '@/lib/use-shop-format';
import type { CartLineView, VoucherOption } from '../utils/checkout';

const TERM_OF_REFUSAL: Readonly<Record<string, TermKey>> = {
  MISSING_DATA: 'price',
  MINIMUM_ORDER: 'minimum',
  CART_TYPE: 'cart',
  BENEFIT_CONFLICT: 'partner',
  VOUCHER_TIER: 'tier',
  COUPON_EXPIRED: 'validity',
  COUPON_NOT_STARTED: 'validity',
  COUPON_INACTIVE: 'validity',
  VOUCHER_BUDGET: 'uses',
  REWARD_UNAVAILABLE: 'uses',
  COUPON_USED_UP: 'uses',
};

export interface IVoucherReason {
  readonly text: string;
  /** The line of its terms that the bag does not meet. */
  readonly term: TermKey | null;
}

interface ICartFacts {
  readonly lines: readonly CartLineView[];
  readonly unpricedProductIds: readonly number[];
}

/** Why a code does not fit this bag and what would make it fit, in the words of the shop. */
export const useVoucherReason = ({ lines, unpricedProductIds }: ICartFacts) => {
  const t = useTranslations('voucherReasons');
  const tTiers = useTranslations('tiers');
  const { money } = useShopFormat();

  return (option: VoucherOption): IVoucherReason | null => {
    const { refusal, missingVnd, minOrderVnd, onlyProducts, excludedProducts, cartType, minTier } = option;
    if (refusal === null)
      return option.discountVnd + option.rankDiscountVnd > 0 ? null : { text: t('nothingOff'), term: null };
    const isScoped = onlyProducts !== null || excludedProducts !== null;
    const names = lines
      .filter(({ productId }) => unpricedProductIds.includes(productId))
      .map(({ product }) => product?.name)
      .join(', ');

    const textOf = (): string => {
      if (refusal === 'MISSING_DATA' && names) return t('unpriced', { names });
      if (missingVnd > 0)
        return t('MINIMUM_ORDER', {
          ...{ missing: money(missingVnd), minimum: money(minOrderVnd) },
          isScoped: String(isScoped),
        });
      if (refusal === 'CART_TYPE') return t(cartType === 'single' ? 'cartSingle' : 'cartBasket');
      if (refusal === 'SKU_INELIGIBLE' && isScoped) return t('scope');
      if (refusal === 'VOUCHER_TIER' && minTier) return t('VOUCHER_TIER', { tier: tTiers(minTier) });
      return t(refusal !== 'MINIMUM_ORDER' && t.has(refusal) ? refusal : 'NOT_FOR_THIS_CART');
    };
    const scope = onlyProducts ? 'only' : excludedProducts ? 'excluded' : 'partner';
    const term = missingVnd > 0 ? 'minimum' : refusal === 'SKU_INELIGIBLE' ? scope : TERM_OF_REFUSAL[refusal];
    return { text: textOf(), term: term ?? null };
  };
};
