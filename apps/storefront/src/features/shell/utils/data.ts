import { formatVnd } from '@mu/ui';
import type { PromoIconName } from '@/components/icons/promo-icon';
import { type Locale } from '@/i18n/config';
import { textsFor } from '@/i18n/texts';
import { CONTACT } from '@/lib/shop/contact';
import { FREESHIP_TIERS } from '@/lib/shop/shipping-offers';

export interface IAnnouncement {
  readonly icon: PromoIconName;
  readonly text: string;
}

/** The standing promises of the shop. */
export const getAnnouncementItems = (locale: Locale): readonly IAnnouncement[] => {
  const t = textsFor(locale, 'promises');
  const topTier = FREESHIP_TIERS[FREESHIP_TIERS.length - 1];
  const maxShip = topTier ? formatVnd(topTier.maxShippingVnd, locale) : formatVnd(50_000, locale);
  const minOrder = topTier ? formatVnd(topTier.minOrderVnd, locale) : formatVnd(2_000_000, locale);
  const pointUnit = formatVnd(40_000, locale);

  return [
    {
      icon: 'truck',
      text: t('freeship', { maxShipping: maxShip, minOrder }),
    },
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
