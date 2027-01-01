import { SITE_NAME } from '@/lib/shop/contact';
import { formatVnd } from '@mu/ui';
import type { Metadata } from 'next';
import { notFound, permanentRedirect } from 'next/navigation';
import { Suspense } from 'react';
import { ProductGifts } from '@/features/catalog/components/product-gifts';
import { ProductDetailPage } from '@/features/catalog/pages/product-detail-page';
import {
  getPublicProduct,
  listAllProducts,
  listProductGifts,
  listRelatedProducts,
  type ProductPageView,
} from '@/features/catalog/utils/data';
import { seoConditionOf } from '@/features/catalog/utils/product-card';
import { getPart } from '@/features/parts/utils/data';
import { partPath } from '@/features/parts/utils/search';
import { getProductReviews } from '@/features/reviews/utils/data';
import { ProductReviewsSection } from '@/features/reviews/components/product-reviews-section';
import { isEnglish, isLocale } from '@/i18n/config';
import { PageTexts } from '@/i18n/page-texts';
import { textsFor } from '@/i18n/texts';
import { getSiteUrl, getStorefrontEnv } from '@/lib/shop/env';
import { unitPath } from '@/lib/shop/product-path';
import type { PageSearchParams } from '@/lib/utils/search-params';
import { breadcrumbSchema, organizationId, productSpecifications, RETURN_POLICY } from '@/seo/json-ld';
import { JsonLdScript } from '@/seo/json-ld-script';
import {
  canonicalOption,
  OG_IMAGE,
  pageMetadata,
  productSeoDescription,
  productSeoTitle,
  successorSlug,
} from '@/seo/metadata';

/** Prices and stock are those of the moment. */
export const dynamic = 'force-dynamic';

interface IProductPageProps {
  readonly params: Promise<{ readonly locale: string; readonly slug: string }>;
  /** `?tinh-trang=<id>` opens the page of a model with one of its other conditions chosen. */
  readonly searchParams: Promise<PageSearchParams>;
}

const ITEM_CONDITIONS: Record<string, string> = {
  new: 'https://schema.org/NewCondition',
  preowned: 'https://schema.org/UsedCondition',
  incomplete: 'https://schema.org/DamagedCondition',
  defective: 'https://schema.org/DamagedCondition',
};

const toAbsoluteUrl = (base: string, url: string): string =>
  url.startsWith('http://') || url.startsWith('https://') ? url : `${base}${url.startsWith('/') ? '' : '/'}${url}`;

const productImages = (base: string, imageUrl: string, images: readonly string[]): readonly string[] =>
  [...new Set([imageUrl, ...images].map((url) => url.trim()).filter(Boolean))].map((url) => toAbsoluteUrl(base, url));

const formatSku = (raw?: string | null, fallback?: string | number): string => {
  const val = (raw ?? (fallback !== undefined ? `MU-${fallback}` : '')).trim();
  if (!val) return 'MU-PROD';
  if (val.length <= 50) return val;
  const shortened = val.replace(/^MU-OWNER-/, 'MU-');
  return shortened.length <= 50 ? shortened : shortened.slice(0, 50);
};

/** A slug that no longer exists moves for good to the page the product has now; one without a successor is a real 404. */
const resolveProductOrSuccessor = async (locale: string, slug: string): Promise<ProductPageView> => {
  const product = await getPublicProduct(slug);
  if (product?.slug === slug) return product;
  // An id, a public UUID, or a duplicate that became this product.
  if (product) permanentRedirect(`/${locale}/san-pham/${product.slug}`);
  // Loose parts have pages of their own.
  const part = await getPart(slug);
  if (part) permanentRedirect(`/${locale}${partPath(part.slug)}`);
  const next = successorSlug(
    slug,
    (await listAllProducts()).map((row) => row.slug),
  );
  if (next) permanentRedirect(`/${locale}/san-pham/${next}`);
  notFound();
};

/** The model as search engines see it: each address of its conditions describes the page of the first one. */
const productForSeo = async ({ params, searchParams }: IProductPageProps) => {
  const [{ locale, slug }, query] = await Promise.all([params, searchParams]);
  const page = await resolveProductOrSuccessor(locale, slug);
  const chosen = page.products.find(({ id }) => String(id) === query['tinh-trang']) ?? page;
  return {
    locale,
    page,
    product: { ...page, ...chosen, condition: seoConditionOf(chosen) },
    canonical: canonicalOption([page, ...page.products]),
  };
};

export async function generateMetadata(props: IProductPageProps): Promise<Metadata> {
  const { locale, product, canonical } = await productForSeo(props);
  const base = getSiteUrl();
  const uiLocale = isEnglish(locale) ? 'en' : 'vi';
  const imageUrl = productImages(base, product.imageUrl, product.images)[0];

  return pageMetadata(base, {
    locale,
    path: `/san-pham/${canonical.slug}`,
    title: productSeoTitle(product, locale),
    description: productSeoDescription(product, locale, formatVnd(product.salePriceVnd, uiLocale), {
      rating: product.rating,
      reviewCount: product.reviewCount,
    }),
    keywords: isEnglish(locale)
      ? [
          product.name,
          product.brandName,
          product.modelCode ?? '',
          product.scale ? `${product.scale} model kit` : '',
          `${product.brandName} model kit`,
          product.condition === 'new' ? `${product.name} new` : `${product.name} pre-owned`,
          'model kit',
        ].filter(Boolean)
      : [
          product.name,
          product.brandName,
          product.modelCode ?? '',
          product.scale ? `mô hình ${product.scale}` : '',
          `mô hình ${product.brandName}`,
          product.condition === 'new' ? `${product.name} new` : `${product.name} 2hand`,
          'mô hình lắp ráp',
        ].filter(Boolean),
    image: imageUrl ? { url: imageUrl, alt: product.name } : undefined,
  });
}

const renderGifts = async (productId: number) => {
  const gifts = await listProductGifts(productId).catch(() => []);
  return <ProductGifts gifts={gifts} />;
};

export default async function Page(props: IProductPageProps) {
  const { locale, page, product, canonical } = await productForSeo(props);
  if (!isLocale(locale)) notFound();
  const base = getSiteUrl();
  // The page is whole without these.
  const [related, reviews] = await Promise.all([
    listRelatedProducts(page.slug).catch(() => []),
    getProductReviews(page.id).catch(() => null),
  ]);
  const description =
    [isEnglish(locale) ? product.descriptionEn : product.descriptionVi, product.description].find(Boolean) ??
    productSeoDescription(product, locale, formatVnd(product.salePriceVnd, locale));
  const images = productImages(base, product.imageUrl, product.images);

  const productSchema = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.name,
    productID: product.uuid,
    sku: formatSku(product.sku, product.id),
    mpn: formatSku([product.modelCode, product.sku].find(Boolean), product.id),
    additionalProperty: productSpecifications(product, locale),
    image: images.length > 0 ? images : [`${base}${OG_IMAGE.path}`],
    description,
    brand: {
      '@type': 'Brand',
      name: product.brandName,
    },
    category:
      product.category?.name ??
      (isEnglish(locale)
        ? product.scale
          ? `${product.scale} scale model kit`
          : 'Model kit'
        : product.scale
          ? `Mô hình lắp ráp tỷ lệ ${product.scale}`
          : 'Mô hình lắp ráp'),
    ...(product.reviewCount > 0 && product.rating > 0
      ? {
          aggregateRating: {
            '@type': 'AggregateRating',
            ratingValue: Math.round(product.rating * 10) / 10,
            reviewCount: product.reviewCount,
            bestRating: 5,
            worstRating: 1,
          },
        }
      : {}),
    ...(reviews && reviews.items.length > 0
      ? {
          review: reviews.items.map(({ rating, author, createdAt, title, content }) => ({
            '@type': 'Review',
            reviewRating: { '@type': 'Rating', ratingValue: rating, bestRating: 5, worstRating: 1 },
            author: { '@type': 'Person', name: author },
            datePublished: createdAt.slice(0, 10),
            name: title,
            ...(content === null ? {} : { reviewBody: content }),
          })),
        }
      : {}),
    offers: page.products.map((unit) => ({
      '@type': 'Offer',
      url: `${base}/${locale}${unitPath(canonical, unit.id)}`,
      sku: formatSku(unit.sku, unit.id),
      priceCurrency: 'VND',
      price: unit.salePriceVnd,
      priceValidUntil: unit.discountEndsAt?.slice(0, 10) ?? '2027-12-31',
      availability: unit.stock > 0 ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
      itemCondition: ITEM_CONDITIONS[seoConditionOf(unit)] ?? ITEM_CONDITIONS.preowned,
      seller: {
        '@type': 'HobbyShop',
        '@id': organizationId(base),
        name: SITE_NAME,
        url: `${base}/`,
      },
      hasMerchantReturnPolicy: RETURN_POLICY,
    })),
  };

  const breadcrumbs = breadcrumbSchema(base, locale, [
    [textsFor(locale, 'crumbs')('store'), '/cua-hang'],
    ...(product.category ? [[product.category.name, `/cua-hang/${product.category.slug}`] as const] : []),
    [product.name, `/san-pham/${canonical.slug}`],
  ]);

  return (
    <>
      <JsonLdScript data={[productSchema, breadcrumbs]} />
      <PageTexts
        locale={locale}
        namespaces={[
          'experience',
          'holdDialog',
          'recommendations',
          'refusals',
          'reviewForm',
          'reviewRewards',
          'sellerStore',
        ]}
      >
        <ProductDetailPage
          locale={locale}
          listingId={page.id}
          product={product}
          units={page.products
            .toSorted((a, b) => a.id - b.id)
            .map((unit) => ({ ...unit, href: unitPath(canonical, unit.id) }))}
          related={related}
          gifts={
            <Suspense key={product.id} fallback={null}>
              {renderGifts(product.id)}
            </Suspense>
          }
          hasAssistant={getStorefrontEnv().hasAssistant}
          reviews={reviews ? <ProductReviewsSection productId={page.id} rating={page.rating} latest={reviews} /> : null}
        />
      </PageTexts>
    </>
  );
}
