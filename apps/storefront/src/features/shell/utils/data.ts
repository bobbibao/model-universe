import { formatVnd } from '@mu/ui';
import type { PromoIconName } from '@/components/icons/promo-icon';
import { type Locale } from '@/i18n/config';
import { textsFor } from '@/i18n/texts';
import { CONTACT } from '@/lib/shop/contact';
import type { IFreeShippingTier } from '@mu/domain';

export interface IAnnouncement {
  readonly icon: PromoIconName;
  readonly text: string;
}

/** The standing promises of the shop. */
export const getAnnouncementItems = (
  locale: Locale,
  freeShipping: readonly IFreeShippingTier[],
): readonly IAnnouncement[] => {
  const t = textsFor(locale, 'promises');
  const [most] = freeShipping.toSorted((a, b) => b.maxShippingVnd - a.maxShippingVnd);
  const pointUnit = formatVnd(40_000, locale);

  return [
    ...(most
      ? [
          {
            icon: 'truck' as const,
            text: t('freeship', {
              maxShipping: formatVnd(most.maxShippingVnd, locale),
              minOrder: formatVnd(most.minOrderVnd, locale),
            }),
          },
        ]
      : []),
    {
      icon: 'coin',
      text: t('points', { amount: pointUnit }),
    },
    {
      icon: 'crown',
      text: t('tiers'),
    },
    {
      icon: 'package',
      text: t('photos'),
    },
    {
      icon: 'user',
      text: t('showroom', { phone: CONTACT.phoneDisplay }),
    },
  ];
};
