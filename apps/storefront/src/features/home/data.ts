import { formatVnd, type IBannerSlide } from '@mu/ui';
import { type Locale } from '@/i18n/config';
import { textsFor } from '@/i18n/texts';
import { FREESHIP_TIERS } from '@/lib/shipping-offers';
import type { ProductCardView } from '@/features/catalog/data';

export const getHomeBannerSlides = (
  locale: Locale,
  copy: {
    readonly heroTitle: string;
    readonly heroLead: string;
    readonly heroPrimary: string;
    readonly heroSecondary: string;
  },
  featured: readonly ProductCardView[],
): readonly IBannerSlide[] => {
  const t = textsFor(locale, 'homePage');
  const topTier = FREESHIP_TIERS[FREESHIP_TIERS.length - 1];
  const photos = featured.slice(0, 3).map((product) => ({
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
      kicker: t('dealsKicker'),
      kickerIconName: 'bolt',
      title: t('dealsTitle', { maxShipping: formatVnd(topTier?.maxShippingVnd ?? 50_000, locale) }),
      description: t('dealsText'),
      primaryAction: { label: t('dealsAction'), href: '/uu-dai', iconName: 'arrow' },
      href: '/uu-dai',
      photos: photos.slice(0, 2),
    },
  ];
};
