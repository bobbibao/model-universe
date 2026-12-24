'use client';

import {
  Badge,
  Breadcrumb,
  Button,
  Divider,
  formatVnd,
  Icon,
  type IProductCardLinkProps,
  PriceTag,
  ProductCard,
  ProductGallery,
  Rating,
} from '@mu/ui';
import { isEnglish, localizePath, type Locale } from '@/i18n/config';
import { Link } from '@/i18n/navigation';
import { CONTACT, messengerWithText } from '@/lib/contact';
import { productConditionLabel } from '@/seo/metadata';
import type { ProductCardView, ProductPageView, ProductUnitView } from '../data';
import { seoConditionOf, toPrices, toProductCardData } from '../product-card';

export interface IProductDetailViewProps {
  readonly locale: Locale;
  /** The condition the visitor looks at, with what the shop says about the model. */
  readonly product: Omit<ProductPageView, 'products'>;
  /** The model in every condition, this one included. */
  readonly units: readonly (ProductUnitView & { readonly href: string })[];
  readonly related: readonly ProductCardView[];
}

const renderCardLink = ({ href, className, 'aria-label': ariaLabel, children }: IProductCardLinkProps) => (
  <Link href={href} className={className} aria-label={ariaLabel}>
    {children}
  </Link>
);

const Facts = ({ rows }: { readonly rows: readonly (readonly [string, string | null | undefined])[] }) => (
  <dl className="grid grid-cols-2 gap-3 text-sm">
    {rows.map(([name, value]) =>
      value ? (
        <div key={name}>
          <dt className="text-muted">{name}</dt>
          <dd className="font-medium text-ink">{value}</dd>
        </div>
      ) : null,
    )}
  </dl>
);

export const ProductDetailView = ({ locale, product, units, related }: IProductDetailViewProps) => {
  const isEn = isEnglish(locale);
  const conditionOf = (unit: ProductUnitView): string =>
    productConditionLabel({ ...unit, condition: seoConditionOf(unit) }, locale);
  const chosen = units.find(({ id }) => id === product.id);
  const conditionText = chosen ? conditionOf(chosen) : '';
  const description = (isEn ? product.descriptionEn : product.descriptionVi) ?? product.description;
  const images = [...new Set([product.imageUrl, ...product.images].filter(Boolean))];

  return (
    <div className="mu-wrap py-10">
      <Breadcrumb
        items={[
          { label: isEn ? 'Home' : 'Trang chủ', href: localizePath(locale, '/') },
          { label: isEn ? 'Store' : 'Cửa hàng', href: localizePath(locale, '/cua-hang') },
          ...(product.category
            ? [{ label: product.category.name, href: localizePath(locale, `/cua-hang/${product.category.slug}`) }]
            : []),
          { label: product.name },
        ]}
        className="mb-5"
      />

      <div className="grid grid-cols-1 gap-8 rounded-panel border border-ivory-line bg-surface p-6 shadow-mu-sm lg:grid-cols-2 lg:p-8">
        <ProductGallery
          key={product.id}
          productName={product.name}
          images={images.map((src, index) => ({ src, alt: `${product.name} ${String(index + 1)}` }))}
          isSoldOut={product.stock <= 0}
        />

        <div className="flex flex-col gap-5">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={product.itemType === 'new' ? 'brand' : 'gold'} appearance="soft">
                {conditionText}
              </Badge>
              {product.scale ? (
                <Badge tone="neutral" appearance="outline">
                  {product.scale}
                </Badge>
              ) : null}
              <Badge tone="navy" appearance="soft">
                {product.brandName}
              </Badge>
            </div>
            <h1 className="mt-3 text-title-lg font-semibold text-navy-950">{product.name}</h1>
            {product.reviewCount > 0 ? (
              <div className="mt-2">
                <Rating
                  value={product.rating}
                  reviewCount={product.reviewCount}
                  locale={locale}
                  shouldShowValue
                  label={
                    isEn
                      ? `Rated ${String(product.rating)} out of 5 by ${String(product.reviewCount)} buyers`
                      : `${String(product.rating)} trên 5 sao từ ${String(product.reviewCount)} người mua`
                  }
                />
              </div>
            ) : null}
          </div>

          <PriceTag
            {...toPrices(product)}
            locale={locale}
            size="detail"
            labels={
              isEn
                ? { saleLabel: 'Sale price', listLabel: 'List', saveLabel: (saved) => `Save ${saved}` }
                : { saleLabel: 'Giá ưu đãi', listLabel: 'Giá gốc', saveLabel: (saved) => `Tiết kiệm ${saved}` }
            }
          />
          <p className="text-sm font-medium text-ink" role="status">
            {product.stock > 0
              ? isEn
                ? `In stock (${String(product.stock)})`
                : `Còn hàng (${String(product.stock)})`
              : isEn
                ? 'Sold out'
                : 'Hết hàng'}
          </p>

          {units.length > 1 ? (
            <nav aria-label={isEn ? 'Conditions of this model' : 'Các tình trạng của mẫu này'}>
              <ul className="flex flex-wrap gap-2">
                {units.map((unit) => (
                  <li key={unit.id}>
                    <Link
                      href={unit.href}
                      scroll={false}
                      aria-current={unit.id === product.id ? 'true' : undefined}
                      className={`inline-flex min-h-11 flex-col justify-center rounded-control border px-4 py-1.5 text-sm transition-colors hover:border-brand ${
                        unit.id === product.id ? 'border-navy-950 bg-paper' : 'border-ivory-line bg-surface'
                      }`}
                    >
                      <span className="font-medium text-ink">{conditionOf(unit)}</span>
                      <span className="text-xs text-muted">
                        {unit.stock > 0 ? formatVnd(unit.salePriceVnd, locale) : isEn ? 'Sold out' : 'Hết hàng'}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ) : null}

          {description ? (
            <p className="text-sm leading-relaxed whitespace-pre-line text-ink-muted">{description}</p>
          ) : null}

          <Divider />

          <Facts
            rows={[
              [isEn ? 'Brand' : 'Hãng', product.brandName],
              [isEn ? 'Model code' : 'Mã sản phẩm', product.modelCode],
              [isEn ? 'Scale' : 'Tỷ lệ', product.scale],
              [isEn ? 'Condition' : 'Tình trạng', conditionText],
              [isEn ? 'Condition note' : 'Ghi chú tình trạng', product.conditionNote],
              [isEn ? 'Box' : 'Tình trạng hộp', product.boxCondition],
              [isEn ? 'Included' : 'Phụ kiện đi kèm', product.includedAccessories.join(', ')],
              [isEn ? 'Missing' : 'Phụ kiện thiếu', product.missingAccessories.join(', ')],
              [isEn ? 'Known defects' : 'Lỗi đã công bố', product.defects.join(', ')],
              [isEn ? 'Dimensions' : 'Kích thước', product.dimensions],
              [isEn ? 'Weight' : 'Khối lượng', product.weight],
            ]}
          />

          <div className="flex flex-wrap gap-3 pt-2">
            <Button asChild variant="primary">
              <a href={CONTACT.zalo} target="_blank" rel="noopener noreferrer">
                <Icon name="phone" size={16} />
                {isEn ? 'Order via Zalo' : 'Đặt nhanh qua Zalo'}
              </a>
            </Button>
            <Button asChild variant="secondary">
              <a
                href={messengerWithText(isEn ? `Inquiry about ${product.name}` : `Hỏi về: ${product.name}`)}
                target="_blank"
                rel="noopener noreferrer"
              >
                {isEn ? 'Ask on Messenger' : 'Nhắn Messenger'}
              </a>
            </Button>
            <Button asChild variant="ghost">
              <Link href="/cua-hang">{isEn ? 'Back to store' : 'Quay lại cửa hàng'}</Link>
            </Button>
          </div>
        </div>
      </div>

      {related.length > 0 ? (
        <section className="mt-12" aria-labelledby="related-products-heading">
          <h2 id="related-products-heading" className="mb-5 text-title-md font-semibold text-navy-950">
            {isEn ? 'Similar kits' : 'Mô hình tương tự'}
          </h2>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {related.map((item) => (
              <ProductCard
                key={item.id}
                product={toProductCardData(item)}
                locale={locale}
                renderLink={renderCardLink}
              />
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
};
