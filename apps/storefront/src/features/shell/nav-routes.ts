import type { IconName } from '@mu/ui';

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
