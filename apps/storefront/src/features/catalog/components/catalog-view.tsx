'use client';

import {
  Badge,
  Breadcrumb,
  EmptyState,
  type IBreadcrumbItem,
  type IProductCardLinkProps,
  Pagination,
  ProductCard,
} from '@mu/ui';
import { isEnglish, localizePath, type Locale } from '@/i18n/config';
import { Link, useRouter } from '@/i18n/navigation';
import type { IFilterChoices, ProductList, PublicCategory } from '../data';
import { CatalogFiltersIsland } from '../islands/catalog-filters.island';
import { toProductCardData } from '../product-card';
import { catalogQueryString, type ICatalogSearch } from '../search';

export interface ICatalogViewProps {
  readonly locale: Locale;
  readonly title: string;
  readonly description: string;
  readonly activeCategorySlug?: string | undefined;
  readonly categories: readonly PublicCategory[];
  readonly choices: IFilterChoices;
  readonly search: ICatalogSearch;
  readonly products: ProductList;
}

export const CatalogView = ({
  locale,
  title,
  description,
  activeCategorySlug,
  categories,
  choices,
  search,
  products: { items, page, perPage, total },
}: ICatalogViewProps) => {
  const router = useRouter();
  const path = activeCategorySlug ? `/cua-hang/${activeCategorySlug}` : '/cua-hang';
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
            {isEn ? `${String(total)} items` : `${String(total)} sản phẩm`}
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

      <CatalogFiltersIsland locale={locale} path={path} search={search} choices={choices} />

      {items.length === 0 ? (
        <EmptyState
          iconName="box"
          title={isEn ? 'No matching kits' : 'Chưa có mô hình phù hợp'}
          description={isEn ? 'Try other filters or another keyword.' : 'Thử bộ lọc khác hoặc đổi từ khóa.'}
        />
      ) : (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {items.map((product) => (
            <ProductCard
              key={product.id}
              product={toProductCardData(product)}
              locale={locale}
              renderLink={renderCardLink}
            />
          ))}
        </div>
      )}

      <Pagination
        className="mt-8"
        page={page}
        totalPages={Math.ceil(total / perPage)}
        onPageChange={(next) => {
          const query = catalogQueryString({ ...search, page: next });
          router.push(query ? `${path}?${query}` : path);
        }}
        labels={
          isEn
            ? {
                navigationLabel: 'Pages',
                previousLabel: 'Previous',
                nextLabel: 'Next',
                pageLabel: (target) => `Page ${String(target)}`,
              }
            : undefined
        }
      />
    </div>
  );
};
