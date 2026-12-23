import { formatVnd, type IBannerSlide, type IProductCardData } from '@mu/ui';
import { isEnglish, type Locale } from '@/i18n/config';
import { FREESHIP_TIERS } from '@/seo/metadata';
import { getPublicProducts, type IFakeProduct } from '@/features/catalog/data';

export const toProductCardData = (product: IFakeProduct): IProductCardData => ({
  id: String(product.id),
  name: product.name,
  href: `/san-pham/${product.slug}`,
  imageUrl: product.imageUrl,
  brandName: product.brandName,
  priceVnd: product.priceVnd,
  salePriceVnd: product.salePriceVnd,
  memberPriceVnd: product.memberPriceVnd,
  discountPercent: product.discountPercent,
  rating: product.rating,
  reviewCount: product.reviewCount,
  soldCount: product.soldCount,
  stock: product.stock,
  isSoldOut: product.stock <= 0,
  isFreeShipping: product.isFreeShipping,
  conditionBadge:
    product.condition === 'new' ? 'New' : product.conditionPercent ? `2hand / ${product.conditionPercent}%` : '2hand',
  conditionTone: product.condition === 'new' ? 'brand' : 'gold',
  tags: [product.scale],
});

export const getHomeBannerSlides = (
  locale: Locale,
  copy: {
    readonly heroTitle: string;
    readonly heroLead: string;
    readonly heroPrimary: string;
    readonly heroSecondary: string;
  },
): readonly IBannerSlide[] => {
  const isEn = isEnglish(locale);
  const topTier = FREESHIP_TIERS[FREESHIP_TIERS.length - 1];
  const featured = getPublicProducts().slice(0, 3);
  const photos = featured.map((product) => ({
    id: String(product.id),
    src: product.imageUrl,
    alt: product.name,
    href: `/san-pham/${product.slug}`,
    title: product.name,
  }));

  return [
    {
      id: 'hero-shop',
      tone: 'light',
      headingLevel: 'h1',
      title: copy.heroTitle,
      description: copy.heroLead,
      primaryAction: { label: copy.heroPrimary, href: '/cua-hang', iconName: 'arrow' },
      secondaryAction: { label: copy.heroSecondary, href: '/uu-dai' },
      photos,
    },
    {
      id: 'hero-deals',
      tone: 'sale',
      headingLevel: 'h2',
      kicker: isEn ? 'Shipping & Member Deals' : 'Ưu đãi vận chuyển & thành viên',
      kickerIconName: 'bolt',
      title: isEn
        ? `Free shipping up to ${formatVnd(topTier?.maxShippingVnd ?? 50_000, locale)}`
        : `Freeship tới ${formatVnd(topTier?.maxShippingVnd ?? 50_000, locale)}`,
      description: isEn
        ? 'Clear condition notes on every pre-owned kit, shockproof packing and nationwide cash-on-delivery shipping.'
        : 'Ghi rõ tình trạng từng món 2hand, đóng gói chống sốc cẩn thận và giao hàng COD toàn quốc từ Gò Vấp, TP.HCM.',
      primaryAction: { label: isEn ? 'Explore deals' : 'Xem ưu đãi hôm nay', href: '/uu-dai', iconName: 'arrow' },
      href: '/uu-dai',
      photos: photos.slice(0, 2),
    },
  ];
};
