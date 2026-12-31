'use client';

import { useTranslations } from 'next-intl';
import { CatalogVisit } from '@/features/recommendations/components/visit';
import { AppliedFilters } from '../components/applied-filters';
import { CatalogFilters } from '../components/catalog-filters';
import { CatalogFrame } from '../components/catalog-frame';
import { CatalogToolbar } from '../components/catalog-toolbar';
import { ProductGrid } from '../components/product-grid';
import type { IFilterChoices, ProductList, PublicCategory } from '../utils/data';
import { type ICatalogSearch, PRODUCT_SORTS } from '../utils/search';
import { useCatalogFilters } from '../hooks/use-catalog-filters';
import { useWideCatalog } from '../hooks/use-wide-catalog';

export interface ICatalogPageProps {
  readonly title: string;
  readonly categories: readonly PublicCategory[];
  readonly choices: IFilterChoices;
  readonly search: ICatalogSearch;
  /** `null` when the shop did not answer. */
  readonly products: ProductList | null;
}

/** The shop: search, filters and the products that match. The address keeps every choice. */
export const CatalogPage = ({ title, categories, choices, search, products: onServer }: ICatalogPageProps) => {
  const t = useTranslations('catalog');
  const tUx = useTranslations('commerceUX');
  const priceLimitVnd = Math.max(choices.maxListPriceVnd, search.minPrice ?? 0, search.maxPrice ?? 0);
  const filters = useCatalogFilters(search, priceLimitVnd);
  const page = useWideCatalog(search, onServer);
  const { products, perPage } = page;

  return (
    <CatalogFrame
      title={title}
      intro={<CatalogVisit search={search.q} categorySlug={search.category || null} />}
      texts={{
        list: t('title'),
        results: t('results', { count: products?.total ?? 0 }),
        loadFailed: t('loadFailed'),
        empty: t('empty'),
        emptyHint: tUx('emptyHint'),
      }}
      found={products}
      perPage={perPage}
      isLoading={filters.isLoading || page.isLoading}
      toolbar={
        <>
          <CatalogToolbar filters={filters} sorts={PRODUCT_SORTS} searchLabel={t('search')} />
          <AppliedFilters
            search={search}
            choices={choices}
            categories={categories}
            onChange={filters.open}
            onReset={filters.reset}
          />
        </>
      }
      filters={
        <CatalogFilters
          search={filters.draft}
          choices={choices}
          priceLimitVnd={priceLimitVnd}
          onChange={filters.change}
        />
      }
      onPageChange={(next) => {
        filters.open({ ...search, page: next });
      }}
      onRetry={() => {
        page.retry();
        filters.reload();
      }}
      onReset={filters.reset}
    >
      <ProductGrid products={products?.items ?? []} />
    </CatalogFrame>
  );
};
