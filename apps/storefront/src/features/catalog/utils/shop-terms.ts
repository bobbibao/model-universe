import { MIN_DEPOSIT_PERCENT, RETURN_WINDOW_DAYS } from '@mu/domain';
import { formatVnd } from '@mu/ui';
import { isEnglish } from '@/i18n/config';
import { textsFor } from '@/i18n/texts';
import { freeshipTierFor } from '@/lib/shop/shipping-offers';

/** How goods of the shop are delivered, paid and returned, in whole sentences. */
export const shopTerms = (locale: string, orderVnd = 0): readonly string[] => {
  const t = textsFor(locale, 'product.terms');
  const { code, maxShippingVnd, minOrderVnd } = freeshipTierFor(orderVnd);
  const money = (amountVnd: number): string => formatVnd(amountVnd, isEnglish(locale) ? 'en' : 'vi');
  return [
    t('delivery', { code, amount: money(maxShippingVnd), minimum: money(minOrderVnd) }),
    t('payment', { percent: MIN_DEPOSIT_PERCENT }),
    t('returns', { days: RETURN_WINDOW_DAYS }),
  ];
};
