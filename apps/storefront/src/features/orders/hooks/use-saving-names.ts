import { useTranslations } from 'next-intl';
import type { ShownPrices } from '../utils/order-prices';

/** The names of what made the order cheaper, each with its code. */
export const useSavingNames = ({ voucher, rank, freeship }: ShownPrices) => {
  const t = useTranslations('checkout.orderBenefits');
  const tTiers = useTranslations('tiers');
  return {
    voucher: voucher && { label: t('voucher', { code: voucher.name }), amountVnd: voucher.amountVnd },
    rank: rank && { label: t('rank', { tier: tTiers(rank.tier) }), amountVnd: rank.amountVnd },
    freeship: freeship && { label: t('freeship', { code: freeship.name }), amountVnd: freeship.amountVnd },
  };
};
