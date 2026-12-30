'use client';

import { useLocale, useTranslations } from 'next-intl';
import { CatalogFrame } from '@/features/catalog/components/catalog-frame';
import { CatalogToolbar } from '@/features/catalog/components/catalog-toolbar';
import { useAddressFilters } from '@/hooks/use-address-filters';
import { isEnglish } from '@/i18n/config';
import { AppliedPartFilters } from '../components/applied-part-filters';
import { PartCard } from '../components/part-card';
import { PartCategoryNav } from '../components/part-category-nav';
import { PartFilters } from '../components/part-filters';
import { PartSuggestions } from '../components/part-suggestions';
import type { PartFilterChoices, PartList } from '../utils/data';
import { nameIn } from '../utils/labels';
import { type IPartSearch, NO_FILTERS, PART_SORTS, PARTS_PER_PAGE, partsAddress } from '../utils/search';
import '../styles/parts.css';

export interface IPartsPageProps {
  readonly choices: PartFilterChoices;
  readonly search: IPartSearch;
  /** `null` when the shop did not answer. */
  readonly parts: PartList | null;
}

/** The shelf of loose parts: search, filters and the parts that match. The address keeps every choice. */
export const PartsPage = ({ choices, search, parts }: IPartsPageProps) => {
  const t = useTranslations('parts');
  const locale = isEnglish(useLocale()) ? 'en' : 'vi';
  const priceLimitVnd = Math.max(choices.maxPriceVnd, search.minPrice ?? 0, search.maxPrice ?? 0);
  const filters = useAddressFilters({ search, empty: NO_FILTERS, priceLimitVnd, addressOf: partsAddress });
  const [slug] = search.category;
  const category = search.category.length === 1 ? choices.categories.find((one) => one.slug === slug) : undefined;

  return (
    <CatalogFrame
      title={category ? nameIn(category, locale) : t('title')}
      intro={
        <>
          <p className="part-intro">{category?.description ?? t('intro')}</p>
          <PartCategoryNav categories={choices.categories} chosen={search.category} />
        </>
      }
      texts={{
        list: t('title'),
        results: t('results', { count: parts?.total ?? 0 }),
        loadFailed: t('loadFailed'),
        empty: t('empty'),
        emptyHint: t('emptyHint'),
      }}
      found={parts}
      perPage={PARTS_PER_PAGE}
      isLoading={filters.isLoading}
      toolbar={
        <>
          <CatalogToolbar filters={filters} sorts={PART_SORTS} searchLabel={t('search')}>
            <PartSuggestions text={filters.draft.q} shownText={search.q} />
          </CatalogToolbar>
          <AppliedPartFilters search={search} choices={choices} onChange={filters.open} onReset={filters.reset} />
        </>
      }
      filters={
        <PartFilters search={filters.draft} choices={choices} priceLimitVnd={priceLimitVnd} onChange={filters.change} />
      }
      onPageChange={(page) => {
        filters.open({ ...search, page });
      }}
      onRetry={filters.reload}
      onReset={filters.reset}
    >
      <div className="catalog-product-grid grid grid-cols-2 gap-3 sm:gap-6 md:grid-cols-3 lg:grid-cols-4">
        {parts?.items.map((part) => (
          <PartCard key={part.id} part={part} />
        ))}
      </div>
    </CatalogFrame>
  );
};
