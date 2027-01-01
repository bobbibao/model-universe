import { RETURN_WINDOW_HOURS } from '@mu/domain';
import { isEnglish } from '@/i18n/config';
import { textsFor } from '@/i18n/texts';
import { CONTACT, SITE_NAME } from '@/lib/shop/contact';
import {
  BUSINESS,
  LOGO_IMAGE,
  OG_IMAGE,
  productConditionLabel,
  SHOP_SERVICES,
  SITE_ALTERNATE_NAMES,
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

const HOURS_PER_DAY = 24;

/** The same for every product, from the rule the server applies. */
export const RETURN_POLICY = {
  '@type': 'MerchantReturnPolicy',
  applicableCountry: 'VN',
  returnPolicyCategory: 'https://schema.org/MerchantReturnFiniteReturnWindow',
  merchantReturnDays: Math.ceil(RETURN_WINDOW_HOURS / HOURS_PER_DAY),
  returnMethod: 'https://schema.org/ReturnByMail',
  returnFees: 'https://schema.org/FreeReturn',
} as const;

export const organizationSchema = (base: string, locale: string) => {
  const tService = textsFor(locale, 'shopServices');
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
    description: textsFor(locale, 'seo')('shop'),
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
        name: tService(service.key),
        url: `${base}/${locale}${service.path}`,
      },
    })),
    hasMerchantReturnPolicy: RETURN_POLICY,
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
  const items: readonly BreadcrumbCrumb[] = [[textsFor(locale, 'crumbs')('home'), ''], ...crumbs];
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
  readonly published: string;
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
    inLanguage: isEnglish(locale) ? 'en' : 'vi',
    dateModified: guide.updated,
    datePublished: guide.published,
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
  const t = textsFor(locale, 'product');
  const rows: readonly (readonly [string, string | null | undefined])[] = [
    [t('brand'), product.brandName],
    [t('modelCode'), product.modelCode],
    [t('scale'), product.scale],
    [t('condition'), productConditionLabel(product, locale)],
  ];
  return rows
    .filter((row): row is readonly [string, string] => Boolean(row[1]))
    .map(([name, value]) => ({ '@type': 'PropertyValue', name, value }));
};
