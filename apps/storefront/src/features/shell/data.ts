import { formatVnd, type IAnnouncementTickerItem } from '@mu/ui';
import { type Locale } from '@/i18n/config';
import { textsFor } from '@/i18n/texts';
import { CONTACT } from '@/lib/contact';
import { FREESHIP_TIERS } from '@/lib/shipping-offers';

export const getAnnouncementItems = (locale: Locale): readonly IAnnouncementTickerItem[] => {
  const t = textsFor(locale, 'promises');
  const topTier = FREESHIP_TIERS[FREESHIP_TIERS.length - 1];
  const maxShip = topTier ? formatVnd(topTier.maxShippingVnd, locale) : formatVnd(50_000, locale);
  const minOrder = topTier ? formatVnd(topTier.minOrderVnd, locale) : formatVnd(2_000_000, locale);
  const pointUnit = formatVnd(40_000, locale);

  return [
    {
      id: 'freeship',
      iconName: 'truck',
      text: t('freeship', { maxShipping: maxShip, minOrder }),
    },
    {
      id: 'points',
      iconName: 'coin',
      text: t('points', { amount: pointUnit }),
    },
    {
      id: 'tiers',
      iconName: 'crown',
      text: t('tiers'),
    },
    {
      id: 'photos',
      iconName: 'package',
      text: t('photos'),
    },
    {
      id: 'showroom',
      iconName: 'user',
      text: t('showroom', { phone: CONTACT.phoneDisplay }),
    },
  ];
};
