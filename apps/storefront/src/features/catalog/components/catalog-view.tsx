'use client';

import { Badge, Breadcrumb, EmptyState, ProductCard, type IBreadcrumbItem, type IProductCardLinkProps } from '@mu/ui';
import { isEnglish, localizePath, type Locale } from '@/i18n/config';
import { Link } from '@/i18n/navigation';
import { toProductCardData } from '@/features/home/data';
import type { IFakeCategory, IFakeProduct } from '../data';

export interface ICatalogViewProps {
  readonly locale: Locale;
  readonly title: string;
  readonly description: string;
  readonly activeCategorySlug?: string | undefined;
  readonly categories: readonly IFakeCategory[];
  readonly products: readonly IFakeProduct[];
}

export const CatalogView = ({
  locale,
  title,
  description,
  activeCategorySlug,
  categories,
  products,
}: ICatalogViewProps) => {
  const isEn = isEnglish(locale);
  const breadcrumbs: readonly IBreadcrumbItem[] = activeCategorySlug
    ? [
        { label: isEn ? 'Home' : 'Trang chủ', href: localizePath(locale, '/') },
        { label: isEn ? 'Store' : 'Cửa hàng', href: localizePath(locale, '/cua-hang') },
        { label: title },
      ]
    : [{ label: isEn ? 'Home' : 'Trang chủ', href: localizePath(locale, '/') }, { label: isEn ? 'Store' : 'Cửa hàng' }];

  const renderCardLink = ({ href, className, 'aria-label': ariaLabel, children }: IProductCardLinkProps) => (
    <Link href={href} className={className} aria-label={ariaLabel}>
      {children}
    </Link>
  );

  return (
    <div className="mu-wrap py-10">
      <Breadcrumb items={breadcrumbs} className="mb-4" />
      <header className="mb-6">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-title-lg font-semibold text-navy-950">{title}</h1>
          <Badge tone="navy" appearance="soft">
            {isEn ? `${products.length} items` : `${products.length} sản phẩm`}
          </Badge>
        </div>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-muted">{description}</p>
      </header>

      <nav aria-label={isEn ? 'Categories' : 'Danh mục'} className="mb-6 flex flex-wrap gap-2">
        <Link
          href="/cua-hang"
          aria-current={!activeCategorySlug ? 'page' : undefined}
          className={`inline-flex min-h-11 items-center rounded-control px-4 text-sm font-medium transition-colors ${
            !activeCategorySlug
              ? 'bg-navy-950 text-white'
              : 'border border-ivory-line bg-surface text-ink hover:border-brand'
          }`}
        >
          {isEn ? 'All kits' : 'Tất cả'}
        </Link>
        {categories.map((category) => {
          const isCurrent = category.slug === activeCategorySlug;
          return (
            <Link
              key={category.slug}
              href={`/cua-hang/${category.slug}`}
              aria-current={isCurrent ? 'page' : undefined}
              className={`inline-flex min-h-11 items-center rounded-control px-4 text-sm font-medium transition-colors ${
                isCurrent ? 'bg-navy-950 text-white' : 'border border-ivory-line bg-surface text-ink hover:border-brand'
              }`}
            >
              {category.name}
            </Link>
          );
        })}
      </nav>

      {products.length === 0 ? (
        <EmptyState
          iconName="box"
          title={isEn ? 'No kits in this category yet' : 'Chưa có sản phẩm trong danh mục này'}
          description={
            isEn ? 'Browse all available model kits in the store.' : 'Xem toàn bộ mô hình đang có tại cửa hàng.'
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {products.map((product) => (
            <ProductCard
              key={product.id}
              product={toProductCardData(product)}
              locale={locale}
              renderLink={renderCardLink}
            />
          ))}
        </div>
      )}
    </div>
  );
};
