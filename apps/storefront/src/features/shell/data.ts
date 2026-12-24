import { formatVnd, type IAnnouncementTickerItem, type IconName } from '@mu/ui';
import { type Locale } from '@/i18n/config';
import { textsFor } from '@/i18n/texts';
import { CONTACT } from '@/lib/contact';
import { FREESHIP_TIERS } from '@/lib/shipping-offers';

export interface IStorefrontNavRoute {
  readonly key: 'catalogShort' | 'offers' | 'servicesShort' | 'guides' | 'about' | 'contact';
  readonly href: string;
}

export const PRIMARY_NAV_ROUTES: readonly IStorefrontNavRoute[] = [
  { key: 'catalogShort', href: '/cua-hang' },
  { key: 'offers', href: '/uu-dai' },
  { key: 'servicesShort', href: '/services' },
  { key: 'guides', href: '/huong-dan' },
] as const;

export interface IMobileQuickNavItem {
  readonly key: 'home' | 'mobileShop' | 'servicesShort' | 'contact' | 'account';
  readonly href: string;
  readonly iconName: IconName;
}

export const MOBILE_QUICK_NAV_ITEMS: readonly IMobileQuickNavItem[] = [
  { key: 'home', href: '/', iconName: 'home' },
  { key: 'mobileShop', href: '/cua-hang', iconName: 'box' },
  { key: 'servicesShort', href: '/services', iconName: 'exchange' },
  { key: 'contact', href: '/contact', iconName: 'phone' },
  { key: 'account', href: '/user-profile', iconName: 'user' },
] as const;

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
