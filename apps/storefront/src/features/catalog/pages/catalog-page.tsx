'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { LineIcon } from '@/components/icons/line-icon';
import { StorePagination } from '@/components/layout/store-pagination';
import { CatalogVisit } from '@/features/recommendations/components/visit';
import { AppliedFilters } from '../components/applied-filters';
import { CatalogFilters } from '../components/catalog-filters';
import { CatalogToolbar } from '../components/catalog-toolbar';
import { ProductGrid, ProductGridSkeleton } from '../components/product-grid';
import type { IFilterChoices, ProductList, PublicCategory } from '../utils/data';
import { type ICatalogSearch, PRODUCT_SORTS } from '../utils/search';
import { useCatalogFilters } from '../hooks/use-catalog-filters';
import { useWideCatalog } from '../hooks/use-wide-catalog';

/** From here the filters stand beside the products, open. */
const DESKTOP = '(min-width: 1024px)';

export interface ICatalogPageProps {
  readonly title: string;
  readonly categories: readonly PublicCategory[];
  readonly choices: IFilterChoices;
  readonly search: ICatalogSearch;
  /** `null` when the shop did not answer. */
  readonly products: ProductList | null;
}

const useFiltersOpen = (): readonly [boolean, (isOpen: boolean) => void] => {
  const [isOpen, setIsOpen] = useState(false);
  useEffect(() => {
    const media = globalThis.matchMedia(DESKTOP);
    const sync = (): void => {
      setIsOpen(media.matches);
    };
    sync();
    media.addEventListener('change', sync);
    return () => {
      media.removeEventListener('change', sync);
    };
  }, []);
  return [isOpen, setIsOpen];
};

const scrollToTop = (): void => {
  const isStill = matchMedia('(prefers-reduced-motion: reduce)').matches;
  window.scrollTo({ top: 0, behavior: isStill ? 'auto' : 'smooth' });
};

/** The shop: search, filters and the products that match. The address keeps every choice. */
export const CatalogPage = ({ title, categories, choices, search, products: onServer }: ICatalogPageProps) => {
  const t = useTranslations('catalog');
  const tCommon = useTranslations('common');
  const tUx = useTranslations('commerceUX');
  const priceLimitVnd = Math.max(choices.maxListPriceVnd, search.minPrice ?? 0, search.maxPrice ?? 0);
  const filters = useCatalogFilters(search, choices.maxListPriceVnd);
  const page = useWideCatalog(search, onServer);
  const [isFiltersOpen, setIsFiltersOpen] = useFiltersOpen();
  const { products, perPage } = page;
  const isLoading = filters.isLoading || page.isLoading;

  const results = products === null ? '' : t('results', { count: products.total });
  return (
    <div className="mu-wrap catalog-page">
      <CatalogVisit search={search.q} categorySlug={search.category || null} />
      <header className="catalog-page-header">
        <h1 className="mu-heading">{title}</h1>
        {products === null && !isLoading ? null : (
          <p role="status" aria-live="polite" className="catalog-results">
            {isLoading ? tCommon('loading') : results}
          </p>
        )}
      </header>
      <div className="catalog-layout">
        <section className="catalog-main" aria-label={t('title')} aria-busy={isLoading}>
          <CatalogToolbar filters={filters} sorts={PRODUCT_SORTS} searchLabel={t('search')} />
          <AppliedFilters
            search={search}
            choices={choices}
            categories={categories}
            onChange={filters.open}
            onReset={filters.reset}
          />
          {products === null && !isLoading ? (
            <div role="alert" className="catalog-error">
              <p>{t('loadFailed')}</p>
              <button
                type="button"
                className="mu-button mu-button-secondary"
                onClick={() => {
                  page.retry();
                  filters.reload();
                }}
              >
                {tCommon('retry')}
              </button>
            </div>
          ) : null}
          {isLoading ? <ProductGridSkeleton count={perPage} /> : null}
          {!isLoading && products?.items.length === 0 ? (
            <div className="catalog-empty">
              <LineIcon name="search" size={32} />
              {products.total > 0 && products.page > Math.max(1, Math.ceil(products.total / products.perPage)) ? (
                <>
                  <h2>{t('pageOutOfRange')}</h2>
                  <button
                    type="button"
                    className="mu-button"
                    onClick={() => {
                      const lastPage = Math.max(1, Math.ceil(products.total / products.perPage));
                      filters.open({ ...search, page: lastPage });
                      scrollToTop();
                    }}
                  >
                    {tCommon('goToPage', { page: Math.max(1, Math.ceil(products.total / products.perPage)) })}
                  </button>
                </>
              ) : (
                <>
                  <h2>{t('empty')}</h2>
                  <p>{tUx('emptyHint')}</p>
                  <button type="button" className="mu-button" onClick={filters.reset}>
                    {tUx('clearFilters')}
                  </button>
                </>
              )}
            </div>
          ) : null}
          {!isLoading && products && products.items.length > 0 ? <ProductGrid products={products.items} /> : null}
          {products === null ? null : (
            <StorePagination
              page={products.page}
              perPage={products.perPage}
              total={products.total}
              onPageChange={(next) => {
                filters.open({ ...search, page: next });
                scrollToTop();
              }}
            />
          )}
        </section>
        <aside className="catalog-sidebar" aria-label={t('filters')}>
          <details
            className="catalog-mobile-filters"
            open={isFiltersOpen}
            onToggle={(event) => {
              setIsFiltersOpen(event.currentTarget.open);
            }}
          >
            <summary>
              <LineIcon name="chart" size={18} />
              {t('filters')}
            </summary>
            <CatalogFilters
              search={filters.draft}
              choices={choices}
              priceLimitVnd={priceLimitVnd}
              onChange={filters.change}
            />
          </details>
        </aside>
      </div>
    </div>
  );
};
