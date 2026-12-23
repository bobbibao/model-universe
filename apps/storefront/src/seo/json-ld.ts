import { isEnglish } from '@/i18n/config';
import { CONTACT } from '@/lib/contact';
import {
  BUSINESS,
  LOGO_IMAGE,
  OG_IMAGE,
  productConditionLabel,
  SHOP_SERVICES,
  SITE_ALTERNATE_NAMES,
  SITE_NAME,
  SITE_SLOGAN,
  type IProductSeoInput,
} from './metadata';

export const organizationId = (base: string): string => `${base}/#organization`;
export const websiteId = (base: string): string => `${base}/#website`;

/** Serialize JSON-LD escaping `<` so catalog text can never close the `<script>` tag. */
export const jsonLd = (payload: unknown): string => JSON.stringify(payload).replace(/</g, '\\u003c');

export interface IOpeningHoursSpec {
  readonly '@type': 'OpeningHoursSpecification';
  readonly dayOfWeek: readonly string[];
  readonly opens: string;
  readonly closes: string;
}

export const openingHours = (hours: string): IOpeningHoursSpec => {
  const [opens = '08:00', closes = '22:00'] = hours.split(/\s*[–-]\s*/);
  return {
    '@type': 'OpeningHoursSpecification',
    dayOfWeek: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
    opens,
    closes,
  };
};

export const organizationSchema = (base: string, locale: string) => {
  const isEn = isEnglish(locale);
  return {
    '@context': 'https://schema.org',
    '@type': 'HobbyShop',
    '@id': organizationId(base),
    name: SITE_NAME,
    alternateName: [...SITE_ALTERNATE_NAMES],
    url: `${base}/`,
    logo: {
      '@type': 'ImageObject',
      url: `${base}${LOGO_IMAGE.path}`,
      width: LOGO_IMAGE.width,
      height: LOGO_IMAGE.height,
    },
    image: `${base}${OG_IMAGE.path}`,
    description: isEn
      ? 'Model Universe (Vũ Trụ Mô Hình) buys and sells model kits in Ho Chi Minh City: Gunpla, mecha and robot kits, Chinese model kits (Motor Nuclear, CangDao and more), new and pre-owned. Buyback, trade, pawn loans and assembly help, with cash-on-delivery shipping across Vietnam.'
      : 'Model Universe (Vũ Trụ Mô Hình) là shop mô hình tại Gò Vấp, TP.HCM: mua bán mô hình lắp ráp (model kit) Gunpla, Mecha, Robot và các dòng kit Trung Quốc như Motor Nuclear, CangDao, hàng New và 2hand. Nhận thu mua, trade, cầm cố và hỗ trợ lắp ráp mô hình, giao hàng COD toàn quốc.',
    slogan: SITE_SLOGAN,
    telephone: BUSINESS.phone,
    email: BUSINESS.email,
    address: {
      '@type': 'PostalAddress',
      streetAddress: BUSINESS.streetAddress,
      addressLocality: BUSINESS.locality,
      addressRegion: BUSINESS.region,
      addressCountry: BUSINESS.country,
    },
    areaServed: [
      { '@type': 'City', name: 'Thành phố Hồ Chí Minh' },
      { '@type': 'Country', name: 'Vietnam' },
    ],
    priceRange: '100.000đ - 45.000.000đ',
    hasMap: CONTACT.mapsUrl,
    openingHoursSpecification: openingHours(CONTACT.hours),
    currenciesAccepted: 'VND',
    paymentAccepted: 'Cash, Bank Transfer, QR Code, Cash on Delivery',
    sameAs: [...BUSINESS.socials],
    contactPoint: {
      '@type': 'ContactPoint',
      telephone: BUSINESS.phone,
      email: BUSINESS.email,
      contactType: 'customer service',
      areaServed: 'VN',
      availableLanguage: ['Vietnamese', 'English'],
    },
    knowsAbout: [
      'Mô hình lắp ráp',
      'Model kit',
      'Gunpla',
      'Mô hình Gundam',
      'Mô hình Mecha',
      'Mô hình Robot',
      'Mô hình lắp ráp Trung Quốc',
      'Motor Nuclear',
      'CangDao',
      'Mô hình 2hand',
      'Thu mua mô hình',
      'Trade mô hình',
      'Cầm cố mô hình',
      'Lắp ráp mô hình',
    ],
    makesOffer: SHOP_SERVICES.map((service) => ({
      '@type': 'Offer',
      itemOffered: {
        '@type': 'Service',
        name: isEn ? service.en : service.vi,
        url: `${base}/${locale}${service.path}`,
      },
    })),
    hasMerchantReturnPolicy: {
      '@type': 'MerchantReturnPolicy',
      applicableCountry: 'VN',
      returnPolicyCategory: 'https://schema.org/MerchantReturnFiniteReturnWindow',
      merchantReturnDays: 7,
      returnMethod: 'https://schema.org/ReturnByMail',
      returnFees: 'https://schema.org/FreeReturn',
    },
  };
};

export const websiteSchema = (base: string, locale: string) => ({
  '@context': 'https://schema.org',
  '@type': 'WebSite',
  '@id': websiteId(base),
  name: SITE_NAME,
  alternateName: [...SITE_ALTERNATE_NAMES],
  url: `${base}/`,
  inLanguage: isEnglish(locale) ? 'en' : 'vi',
  publisher: { '@id': organizationId(base) },
  potentialAction: {
    '@type': 'SearchAction',
    target: { '@type': 'EntryPoint', urlTemplate: `${base}/${locale}/cua-hang?q={search_term_string}` },
    'query-input': 'required name=search_term_string',
  },
});

export interface IProductListEntry {
  readonly name: string;
  readonly slug?: string | undefined;
}

export const productItemList = (base: string, locale: string, products: readonly IProductListEntry[]) => ({
  '@type': 'ItemList',
  itemListElement: products
    .filter((product): product is { readonly name: string; readonly slug: string } => Boolean(product.slug))
    .map((product, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: product.name,
      url: `${base}/${locale}/san-pham/${product.slug}`,
    })),
});

export type BreadcrumbCrumb = readonly [name: string, path: string];

export const breadcrumbSchema = (base: string, locale: string, crumbs: readonly BreadcrumbCrumb[]) => {
  const items: readonly BreadcrumbCrumb[] = [[isEnglish(locale) ? 'Home' : 'Trang chủ', ''], ...crumbs];
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map(([name, path], index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name,
      item: `${base}/${locale}${path}`,
    })),
  };
};

export interface IServiceSchemaInput {
  readonly path: string;
  readonly name: string;
  readonly serviceType: string;
  readonly description: string;
}

export const serviceSchema = (base: string, locale: string, service: IServiceSchemaInput) => ({
  '@context': 'https://schema.org',
  '@type': 'Service',
  name: service.name,
  serviceType: service.serviceType,
  description: service.description,
  url: `${base}/${locale}${service.path}`,
  provider: { '@type': 'HobbyShop', '@id': organizationId(base), name: SITE_NAME, url: `${base}/` },
  areaServed: [
    { '@type': 'City', name: 'Thành phố Hồ Chí Minh' },
    { '@type': 'Country', name: 'Vietnam' },
  ],
});

export interface IFaqSchemaItem {
  readonly question: string;
  readonly answer: string;
}

export const faqSchema = (items: readonly IFaqSchemaItem[]) => ({
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  mainEntity: items.map((item) => ({
    '@type': 'Question',
    name: item.question,
    acceptedAnswer: { '@type': 'Answer', text: item.answer },
  })),
});

export interface IArticleSchemaInput {
  readonly slug: string;
  readonly title: string;
  readonly description: string;
  readonly answer: string;
  readonly updated: string;
}

export const articleSchema = (base: string, locale: string, guide: IArticleSchemaInput) => {
  const url = `${base}/${locale}/huong-dan/${guide.slug}`;
  return {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: guide.title,
    description: guide.description,
    abstract: guide.answer,
    inLanguage: 'vi',
    dateModified: guide.updated,
    datePublished: guide.updated,
    mainEntityOfPage: url,
    url,
    image: `${base}${OG_IMAGE.path}`,
    author: { '@type': 'Organization', '@id': organizationId(base), name: SITE_NAME, url: `${base}/` },
    publisher: { '@id': organizationId(base) },
  };
};

export const productSpecifications = (
  product: IProductSeoInput & { readonly modelCode?: string | null | undefined },
  locale: string,
) => {
  const isEn = isEnglish(locale);
  const rows: readonly (readonly [string, string | null | undefined])[] = [
    [isEn ? 'Brand' : 'Hãng', product.brandName],
    [isEn ? 'Model code' : 'Mã sản phẩm', product.modelCode],
    [isEn ? 'Scale' : 'Tỷ lệ', product.scale],
    [isEn ? 'Condition' : 'Tình trạng', productConditionLabel(product, locale)],
  ];
  return rows
    .filter((row): row is readonly [string, string] => Boolean(row[1]))
    .map(([name, value]) => ({ '@type': 'PropertyValue', name, value }));
};
