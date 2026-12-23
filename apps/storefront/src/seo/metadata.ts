import type { Metadata } from 'next';
import { isEnglish } from '@/i18n/config';
import { CONTACT } from '@/lib/contact';
import type { IStorefrontEnv } from '@/lib/env';

export const SITE_NAME = 'Model Universe';
export const SITE_ALTERNATE_NAMES = [
  'Vũ Trụ Mô Hình',
  'Vũ Trụ Mô Hình | Model Universe',
  'Model Universe Việt Nam',
  'modeluniverse.vn',
] as const;
export const SITE_SLOGAN = 'Kết nối đam mê – Mở rộng bộ sưu tập';
const BRAND_ASSET_VERSION = '20261213';

const brandAsset = (path: string): string => `${path}?v=${BRAND_ASSET_VERSION}`;

export const OG_IMAGE = { path: brandAsset('/images/store/og-cover.jpg'), width: 1200, height: 630 } as const;
export const LOGO_IMAGE = { path: brandAsset('/icons/logo.png'), width: 512, height: 512 } as const;
export const BRAND_ICONS = {
  favicon: brandAsset('/favicon.ico'),
  icon48: brandAsset('/icons/icon-48.png'),
  icon192: brandAsset('/icons/icon-192.png'),
  icon512: brandAsset('/icons/icon-512.png'),
  maskable512: brandAsset('/icons/icon-maskable-512.png'),
  apple: brandAsset('/icons/apple-touch-icon.png'),
} as const;

export interface IFreeshipTier {
  readonly code: string;
  readonly minOrderVnd: number;
  readonly maxShippingVnd: number;
}

// Same tiers as apps/web-ecommerce/src/shared/promotions.ts until the promotions API ships.
export const FREESHIP_TIERS: readonly IFreeshipTier[] = [
  { code: 'FREESHIP30', minOrderVnd: 500_000, maxShippingVnd: 30_000 },
  { code: 'FREESHIP50', minOrderVnd: 2_000_000, maxShippingVnd: 50_000 },
] as const;

const FREESHIP_MAX_K = Math.max(...FREESHIP_TIERS.map((tier) => tier.maxShippingVnd)) / 1000;

export const shippingOfferText = (locale: string): string =>
  isEnglish(locale)
    ? `free shipping up to ${FREESHIP_MAX_K}k VND on eligible orders`
    : `freeship tới ${FREESHIP_MAX_K}k cho đơn đủ điều kiện`;

export const BUSINESS = {
  phone: CONTACT.phone,
  phoneDisplay: CONTACT.phoneDisplay,
  email: CONTACT.email,
  streetAddress: CONTACT.streetAddress,
  locality: CONTACT.locality,
  region: CONTACT.region,
  country: 'VN',
  socials: [CONTACT.facebook, CONTACT.tiktok, CONTACT.zalo],
} as const;

export const SHOP_SERVICES = [
  { path: '/cua-hang', vi: 'Mua bán mô hình lắp ráp New & 2hand', en: 'New and pre-owned model kits for sale' },
  { path: '/services/sell', vi: 'Thu mua mô hình Gunpla, Mecha, kit Trung Quốc', en: 'Model kit buyback' },
  { path: '/services/trade', vi: 'Trade, trao đổi và thu cũ đổi mới mô hình', en: 'Model kit trade and trade-in' },
  { path: '/services/pawn', vi: 'Cầm cố mô hình theo thỏa thuận', en: 'Model kit pawn loans' },
  { path: '/contact', vi: 'Hỗ trợ lắp ráp và hoàn thiện mô hình', en: 'Model kit assembly and finishing help' },
  { path: '/contact', vi: 'Tư vấn chọn mô hình theo nhu cầu và ngân sách', en: 'Kit advice for your budget' },
] as const;

const SEARCH_TITLE_CHARS = 65;
export const SEARCH_DESCRIPTION_CHARS = 160;

export interface IFamilyMember {
  readonly id: number;
  readonly modelFamilyId?: number | null | undefined;
  readonly partnerId?: number | null | undefined;
}

const familyKey = (row: IFamilyMember): string =>
  row.modelFamilyId ? `${row.modelFamilyId}:${row.partnerId ?? ''}` : `#${row.id}`;

/** Keep only the lowest-id canonical listing per model family and seller for sitemap and search engines. */
export const familyCanonicals = <T extends IFamilyMember>(rows: readonly T[]): T[] => {
  const first = new Map<string, T>();
  for (const row of rows) {
    const key = familyKey(row);
    const current = first.get(key);
    if (!current || row.id < current.id) {
      first.set(key, row);
    }
  }
  return rows.filter((row) => first.get(familyKey(row)) === row);
};

export const canonicalOption = <T extends { readonly id: number }>(options: readonly [T, ...T[]]): T => {
  let lowest = options[0];
  for (const option of options) {
    if (option.id < lowest.id) {
      lowest = option;
    }
  }
  return lowest;
};

/** Escape XML special characters so CDN image query strings never break /sitemap.xml. */
export const sitemapXmlUrl = (url: string): string =>
  url
    .replace(/&(?!(?:amp|lt|gt|quot|apos);)/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');

/** Trim a search snippet cleanly at a word boundary without leaving trailing punctuation. */
export const searchDescription = (text: string, max = SEARCH_DESCRIPTION_CHARS): string => {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max - 1);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), max - 40)).replace(/[\s,.;:–-]+$/, '')}…`;
};

interface IPageSeoImage {
  readonly url: string;
  readonly width?: number | undefined;
  readonly height?: number | undefined;
  readonly alt?: string | undefined;
}

export interface IPageSeo {
  readonly locale: string;
  /** Path after the locale: '' for the home page, or '/cua-hang', '/san-pham/<slug>'. */
  readonly path: string;
  readonly title: string;
  readonly description: string;
  readonly keywords?: readonly string[] | undefined;
  readonly isAbsoluteTitle?: boolean | undefined;
  readonly image?: IPageSeoImage | undefined;
  readonly isNoIndex?: boolean | undefined;
}

export const privatePageMetadata = (title: string): Metadata => ({
  title,
  robots: { index: false, follow: false },
});

export const localizedPrivateMetadata =
  (vi: string, en: string, extra: Metadata = {}) =>
  async ({ params }: { readonly params: Promise<{ readonly locale: string }> }): Promise<Metadata> => ({
    ...privatePageMetadata(isEnglish((await params).locale) ? en : vi),
    ...extra,
  });

export const pageMetadata = (base: string, page: IPageSeo): Metadata => {
  const url = `${base}/${page.locale}${page.path}`;
  const branded = `${page.title} | ${SITE_NAME}`;
  const socialTitle = page.isAbsoluteTitle ? page.title : branded;
  const isTitleShortEnough = branded.length <= SEARCH_TITLE_CHARS;
  const image: IPageSeoImage = page.image ?? {
    url: `${base}${OG_IMAGE.path}`,
    width: OG_IMAGE.width,
    height: OG_IMAGE.height,
  };

  return {
    title: page.isAbsoluteTitle || !isTitleShortEnough ? { absolute: page.title } : page.title,
    description: searchDescription(page.description),
    ...(page.keywords?.length ? { keywords: [...page.keywords] } : {}),
    alternates: {
      canonical: url,
      languages: {
        vi: `${base}/vi${page.path}`,
        en: `${base}/en${page.path}`,
        'x-default': `${base}/vi${page.path}`,
      },
    },
    openGraph: {
      type: 'website',
      siteName: SITE_NAME,
      title: socialTitle,
      description: page.description,
      url,
      images: [
        {
          url: image.url,
          ...(image.width !== undefined ? { width: image.width } : {}),
          ...(image.height !== undefined ? { height: image.height } : {}),
          alt: image.alt ?? socialTitle,
        },
      ],
      locale: isEnglish(page.locale) ? 'en_US' : 'vi_VN',
      alternateLocale: isEnglish(page.locale) ? ['vi_VN'] : ['en_US'],
    },
    twitter: {
      card: 'summary_large_image',
      title: socialTitle,
      description: page.description,
      images: [image.url],
    },
    ...(page.isNoIndex ? { robots: { index: false, follow: true } } : {}),
  };
};

export const buildRootMetadata = (env: IStorefrontEnv): Metadata => {
  const base = env.siteUrl;
  const title = 'Vũ Trụ Mô Hình (Model Universe) – Mô Hình Lắp Ráp New & 2hand';
  const description =
    'Model Universe – Vũ Trụ Mô Hình: mua bán mô hình lắp ráp Gunpla, Mecha, kit Trung Quốc New & 2hand. Thu mua, trade, cầm cố. Gò Vấp, TP.HCM, COD toàn quốc.';

  return {
    metadataBase: new URL(base),
    applicationName: SITE_NAME,
    title: {
      default: title,
      template: `%s | ${SITE_NAME}`,
    },
    description,
    authors: [{ name: SITE_NAME, url: base }],
    creator: SITE_NAME,
    publisher: SITE_NAME,
    formatDetection: {
      email: false,
      address: false,
      telephone: false,
    },
    openGraph: {
      type: 'website',
      siteName: SITE_NAME,
      title,
      description,
      url: base,
      images: [{ url: `${base}${OG_IMAGE.path}`, width: OG_IMAGE.width, height: OG_IMAGE.height, alt: title }],
      locale: 'vi_VN',
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: [`${base}${OG_IMAGE.path}`],
    },
    robots: {
      index: true,
      follow: true,
      googleBot: {
        index: true,
        follow: true,
        'max-video-preview': -1,
        'max-image-preview': 'large',
        'max-snippet': -1,
      },
    },
    ...(env.googleSiteVerification || env.bingSiteVerification
      ? {
          verification: {
            ...(env.googleSiteVerification ? { google: env.googleSiteVerification } : {}),
            ...(env.bingSiteVerification ? { other: { 'msvalidate.01': env.bingSiteVerification } } : {}),
          },
        }
      : {}),
    icons: {
      icon: [
        { url: BRAND_ICONS.favicon, sizes: '32x32' },
        { url: BRAND_ICONS.icon48, sizes: '48x48', type: 'image/png' },
        { url: BRAND_ICONS.icon192, sizes: '192x192', type: 'image/png' },
        { url: BRAND_ICONS.icon512, sizes: '512x512', type: 'image/png' },
      ],
      shortcut: BRAND_ICONS.favicon,
      apple: [{ url: BRAND_ICONS.apple, sizes: '180x180', type: 'image/png' }],
    },
  };
};

export interface IProductSeoInput {
  readonly name: string;
  readonly brandName?: string | null | undefined;
  readonly scale?: string | null | undefined;
  readonly condition?: string | undefined;
  readonly conditionPercent?: number | null | undefined;
  readonly assemblyState?: string | null | undefined;
}

const ASSEMBLY_LABELS: Record<string, { readonly vi: string; readonly en: string }> = {
  unassembled: { vi: 'chưa ráp', en: 'unbuilt' },
  partially_assembled: { vi: 'ráp dở', en: 'partly built' },
  assembled: { vi: 'đã ráp', en: 'built' },
  painted: { vi: 'đã ráp, đã sơn', en: 'built and painted' },
};

const includesText = (text: string, part: string): boolean => text.toLowerCase().includes(part.toLowerCase());

export const successorSlug = (oldSlug: string, slugs: readonly string[]): string | undefined => {
  const old = oldSlug.toLowerCase();
  const containing = slugs.filter((slug) => slug !== old && `-${slug}-`.includes(`-${old}-`));
  if (containing.length > 0) {
    return containing.reduce((shortest, current) => (current.length < shortest.length ? current : shortest));
  }
  const words = old.split('-');
  const codeAt = words.findIndex((word, index) => {
    const previous = words[index - 1];
    return index > 0 && previous !== undefined && /\d/.test(word) && /^[a-z]{2,4}$/.test(previous);
  });
  if (codeAt < 0) return undefined;
  const codePrefix = words[codeAt - 1];
  const codeNumber = words[codeAt];
  if (!codePrefix || !codeNumber) return undefined;
  const code = `-${codePrefix}-${codeNumber}-`;
  const score = (slug: string): number => {
    const own = new Set(slug.split('-'));
    return words.filter((word) => own.has(word)).length * 1000 - slug.length;
  };
  return slugs
    .filter((slug) => `-${slug}-`.includes(code))
    .reduce<string | undefined>(
      (best, slug) => (best === undefined || score(slug) > score(best) ? slug : best),
      undefined,
    );
};

export const categoryKitName = (name: string, locale: string): string => {
  const bare = name.replace(/^mô hình\s+/i, '');
  return isEnglish(locale) ? bare : `Mô hình ${bare}`;
};

export const productConditionLabel = (product: IProductSeoInput, locale: string): string => {
  const isEn = isEnglish(locale);
  if (product.condition === 'new') return 'New';
  const percent = product.conditionPercent ? ` ${product.conditionPercent}%` : '';
  const assembly = product.assemblyState ? ASSEMBLY_LABELS[product.assemblyState] : undefined;
  const flaw =
    product.condition === 'incomplete'
      ? isEn
        ? 'missing parts'
        : 'thiếu phụ kiện'
      : product.condition === 'defective'
        ? isEn
          ? 'has defects'
          : 'có lỗi'
        : '';
  return [`${isEn ? 'Pre-owned' : '2hand'}${percent}`, assembly?.[isEn ? 'en' : 'vi'], flaw].filter(Boolean).join(', ');
};

export const productSeoTitle = (product: IProductSeoInput, locale: string): string => {
  const isEn = isEnglish(locale);
  const name = isEn || includesText(product.name, 'mô hình') ? product.name : `Mô hình ${product.name}`;
  const scale = product.scale && !includesText(product.name, product.scale) ? ` ${product.scale}` : '';
  const brand = product.brandName && !includesText(product.name, product.brandName) ? `${product.brandName} ` : '';
  return `${name}${scale} – ${brand}${productConditionLabel(product, locale)}`;
};

export const productSeoDescription = (
  product: IProductSeoInput,
  locale: string,
  priceText: string,
  reviews?: { readonly rating: number; readonly reviewCount: number },
): string => {
  const condition = productConditionLabel(product, locale);
  const brand = product.brandName && !includesText(product.name, product.brandName) ? ` ${product.brandName}` : '';
  const scale = product.scale && !includesText(product.name, product.scale) ? ` ${product.scale}` : '';
  const isRated = Boolean(reviews && reviews.reviewCount > 0 && reviews.rating > 0);
  const stars =
    isRated && reviews ? (Math.round(reviews.rating * 10) / 10).toLocaleString(isEnglish(locale) ? 'en' : 'vi') : '';
  if (isEnglish(locale)) {
    const ratingText =
      isRated && reviews
        ? ` Rated ${stars}/5 by ${reviews.reviewCount} buyer${reviews.reviewCount > 1 ? 's' : ''}.`
        : '';
    return `Buy ${product.name}${brand}${scale} (${condition}) for ${priceText}.${ratingText} Clear condition notes, careful packing, cash on delivery across Vietnam. Model Universe, Ho Chi Minh City.`;
  }
  const name = includesText(product.name, 'mô hình') ? product.name : `mô hình ${product.name}`;
  const ratingText = isRated && reviews ? ` ★ ${stars}/5 từ ${reviews.reviewCount} người mua.` : '';
  return `Mua ${name}${brand}${scale} (${condition}) giá ${priceText}.${ratingText} Tình trạng ghi rõ, đóng gói kỹ, ship COD toàn quốc. Model Universe – Gò Vấp, TP.HCM.`;
};
