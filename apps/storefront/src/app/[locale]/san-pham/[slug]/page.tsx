import { formatVnd } from '@mu/ui';
import type { Metadata } from 'next';
import { notFound, permanentRedirect } from 'next/navigation';
import { ProductDetailView } from '@/features/catalog/components/product-detail-view';
import { findPublicProduct, getPublicProducts, type IFakeProduct } from '@/features/catalog/data';
import { isEnglish, isLocale } from '@/i18n/config';
import { getSiteUrl } from '@/lib/env';
import { breadcrumbSchema, organizationId, productSpecifications } from '@/seo/json-ld';
import { JsonLdScript } from '@/seo/json-ld-script';
import {
  canonicalOption,
  pageMetadata,
  productSeoDescription,
  productSeoTitle,
  SITE_NAME,
  successorSlug,
} from '@/seo/metadata';

interface IProductPageProps {
  readonly params: Promise<{ readonly locale: string; readonly slug: string }>;
}

const ITEM_CONDITIONS: Record<string, string> = {
  new: 'https://schema.org/NewCondition',
  preowned: 'https://schema.org/UsedCondition',
  incomplete: 'https://schema.org/DamagedCondition',
  defective: 'https://schema.org/DamagedCondition',
};

const toAbsoluteUrl = (base: string, url: string): string =>
  url.startsWith('http://') || url.startsWith('https://') ? url : `${base}${url.startsWith('/') ? '' : '/'}${url}`;

const formatSku = (raw?: string | null, fallback?: string | number): string => {
  const val = (raw ?? (fallback !== undefined ? `MU-${fallback}` : '')).trim();
  if (!val) return 'MU-PROD';
  if (val.length <= 50) return val;
  const shortened = val.replace(/^MU-OWNER-/, 'MU-');
  return shortened.length <= 50 ? shortened : shortened.slice(0, 50);
};

const resolveProductOrSuccessor = (locale: string, slug: string): IFakeProduct => {
  const product = findPublicProduct(slug);
  if (product) return product;
  const next = successorSlug(
    slug,
    getPublicProducts().map((row) => row.slug),
  );
  if (next) permanentRedirect(`/${locale}/san-pham/${next}`);
  notFound();
};

export function generateStaticParams(): { slug: string }[] {
  return getPublicProducts().map((product) => ({ slug: product.slug }));
}

export async function generateMetadata({ params }: IProductPageProps): Promise<Metadata> {
  const { locale, slug } = await params;
  const product = resolveProductOrSuccessor(locale, slug);
  const base = getSiteUrl();
  const canonical = canonicalOption([product]);
  const uiLocale = isEnglish(locale) ? 'en' : 'vi';
  const effectivePriceVnd = product.salePriceVnd ?? product.priceVnd;
  const imageUrl = product.imageUrl ? toAbsoluteUrl(base, product.imageUrl) : undefined;

  return pageMetadata(base, {
    locale,
    path: `/san-pham/${canonical.slug}`,
    title: productSeoTitle(product, locale),
    description: productSeoDescription(product, locale, formatVnd(effectivePriceVnd, uiLocale), {
      rating: product.rating,
      reviewCount: product.reviewCount,
    }),
    keywords: [
      product.name,
      product.brandName,
      product.modelCode,
      product.scale ? `mô hình ${product.scale}` : '',
      `mô hình ${product.brandName}`,
      product.condition === 'new' ? `${product.name} new` : `${product.name} 2hand`,
      'mô hình lắp ráp',
    ].filter(Boolean),
    image: imageUrl ? { url: imageUrl, alt: product.name } : undefined,
  });
}

export default async function ProductPage({ params }: IProductPageProps) {
  const { locale, slug } = await params;
  if (!isLocale(locale)) notFound();
  const product = resolveProductOrSuccessor(locale, slug);
  const base = getSiteUrl();
  const isEn = isEnglish(locale);
  const canonical = canonicalOption([product]);
  const effectivePriceVnd = product.salePriceVnd ?? product.priceVnd;
  const description =
    (isEn ? product.descriptionEn : product.descriptionVi) ||
    productSeoDescription(product, locale, formatVnd(effectivePriceVnd, locale));
  const validFromDate = product.createdAt.slice(0, 10) || '2026-01-01';

  const productSchema = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.name,
    productID: product.uuid,
    sku: formatSku(product.sku, product.id),
    mpn: formatSku(product.modelCode || product.sku, product.id),
    additionalProperty: productSpecifications(product, locale),
    image: [...new Set([product.imageUrl, ...product.images].filter(Boolean))].map((img) => toAbsoluteUrl(base, img)),
    description,
    brand: {
      '@type': 'Brand',
      name: product.brandName,
    },
    category: product.categoryName || (product.scale ? `Mô hình lắp ráp tỷ lệ ${product.scale}` : 'Mô hình lắp ráp'),
    ...(product.reviewCount > 0
      ? {
          aggregateRating: {
            '@type': 'AggregateRating',
            ratingValue: product.rating,
            reviewCount: product.reviewCount,
            bestRating: 5,
            worstRating: 1,
          },
        }
      : {}),
    offers: [
      {
        '@type': 'Offer',
        url: `${base}/${locale}/san-pham/${canonical.slug}`,
        sku: formatSku(product.sku, product.id),
        priceCurrency: 'VND',
        price: effectivePriceVnd,
        priceValidUntil: '2027-12-31',
        validFrom: validFromDate,
        availability: product.stock > 0 ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
        itemCondition: ITEM_CONDITIONS[product.condition] ?? ITEM_CONDITIONS.preowned,
        seller: {
          '@type': 'HobbyShop',
          '@id': organizationId(base),
          name: SITE_NAME,
          url: `${base}/`,
        },
        hasMerchantReturnPolicy: {
          '@type': 'MerchantReturnPolicy',
          applicableCountry: 'VN',
          returnPolicyCategory: 'https://schema.org/MerchantReturnFiniteReturnWindow',
          merchantReturnDays: 7,
          returnMethod: 'https://schema.org/ReturnByMail',
          returnFees: 'https://schema.org/FreeReturn',
        },
      },
    ],
  };

  const breadcrumbs = breadcrumbSchema(base, locale, [
    [isEn ? 'Store' : 'Cửa hàng', '/cua-hang'],
    [product.categoryName, `/cua-hang/${product.categorySlug}`],
    [product.name, `/san-pham/${canonical.slug}`],
  ]);

  return (
    <>
      <JsonLdScript data={[productSchema, breadcrumbs]} />
      <ProductDetailView locale={locale} product={product} />
    </>
  );
}
