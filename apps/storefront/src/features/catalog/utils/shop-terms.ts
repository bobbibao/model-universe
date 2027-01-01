import { freeShippingFor, type IFreeShippingTier, MIN_DEPOSIT_PERCENT, RETURN_WINDOW_HOURS } from '@mu/domain';
import { formatVnd } from '@mu/ui';
import { isEnglish } from '@/i18n/config';
import { textsFor } from '@/i18n/texts';

/** How goods of the shop are delivered, paid and returned, in whole sentences. */
export const shopTerms = (
  locale: string,
  freeShipping: readonly IFreeShippingTier[],
  orderVnd = 0,
): readonly string[] => {
  const t = textsFor(locale, 'product.terms');
  const tier = freeShippingFor(freeShipping, orderVnd);
  const money = (amountVnd: number): string => formatVnd(amountVnd, isEnglish(locale) ? 'en' : 'vi');
  return [
    tier
      ? t('delivery', { code: tier.code, amount: money(tier.maxShippingVnd), minimum: money(tier.minOrderVnd) })
      : t('deliveryOnly'),
    t('payment', { percent: MIN_DEPOSIT_PERCENT }),
    t('returns', { hours: RETURN_WINDOW_HOURS }),
  ];
};
