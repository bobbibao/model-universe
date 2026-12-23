import { formatVnd, type IAnnouncementTickerItem, type IconName } from '@mu/ui';
import { isEnglish, type Locale } from '@/i18n/config';
import { CONTACT } from '@/lib/contact';
import { FREESHIP_TIERS } from '@/seo/metadata';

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
  readonly key: 'home' | 'mobileShop' | 'servicesShort' | 'contact';
  readonly href: string;
  readonly iconName: IconName;
}

export const MOBILE_QUICK_NAV_ITEMS: readonly IMobileQuickNavItem[] = [
  { key: 'home', href: '/', iconName: 'home' },
  { key: 'mobileShop', href: '/cua-hang', iconName: 'box' },
  { key: 'servicesShort', href: '/services', iconName: 'exchange' },
  { key: 'contact', href: '/contact', iconName: 'phone' },
] as const;

export const getAnnouncementItems = (locale: Locale): readonly IAnnouncementTickerItem[] => {
  const isEn = isEnglish(locale);
  const topTier = FREESHIP_TIERS[FREESHIP_TIERS.length - 1];
  const maxShip = topTier ? formatVnd(topTier.maxShippingVnd, locale) : formatVnd(50_000, locale);
  const minOrder = topTier ? formatVnd(topTier.minOrderVnd, locale) : formatVnd(2_000_000, locale);
  const pointUnit = formatVnd(40_000, locale);

  return [
    {
      id: 'freeship',
      iconName: 'truck',
      text: isEn
        ? `Free shipping up to ${maxShip} on orders from ${minOrder}`
        : `Freeship tới ${maxShip} cho đơn từ ${minOrder}`,
    },
    {
      id: 'points',
      iconName: 'coin',
      text: isEn
        ? `1 point for every ${pointUnit} spent, traded for vouchers`
        : `Tích 1 điểm mỗi ${pointUnit}, đổi điểm lấy voucher`,
    },
    {
      id: 'tiers',
      iconName: 'crown',
      text: isEn
        ? 'Member tiers take up to 2% more off an eligible voucher'
        : 'Hạng thành viên giảm thêm tới 2% cùng một mã đủ điều kiện',
    },
    {
      id: 'photos',
      iconName: 'package',
      text: isEn ? 'Real photos of the exact model you receive' : 'Ảnh chụp thực tế đúng mô hình bạn nhận',
    },
    {
      id: 'showroom',
      iconName: 'user',
      text: isEn
        ? `Visit the showroom or call ${CONTACT.phoneDisplay}`
        : `Xem hàng tại shop · Hotline ${CONTACT.phoneDisplay}`,
    },
  ];
};
