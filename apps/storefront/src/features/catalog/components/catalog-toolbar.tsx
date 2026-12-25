'use client';

import { useTranslations } from 'next-intl';
import { LineIcon } from '@/components/line-icon';
import { PRODUCT_SORTS, SEARCH_FIELD_ID } from '../utils/search';
import type { useCatalogFilters } from '../hooks/use-catalog-filters';

export interface ICatalogToolbarProps {
  readonly filters: ReturnType<typeof useCatalogFilters>;
}

/** The magnifier of the header leads to the field, ready to type in. */
const focusWhenAsked = (field: HTMLInputElement | null): void => {
  if (location.hash === `#${SEARCH_FIELD_ID}`) field?.focus();
};

/** The words are sent with Enter or the arrow, another order works at once. */
export const CatalogToolbar = ({ filters: { draft, type, change, open } }: ICatalogToolbarProps) => {
  const t = useTranslations('catalog');
  return (
    <div className="catalog-toolbar">
      <form
        className="catalog-search-input"
        role="search"
        onSubmit={(event) => {
          event.preventDefault();
          open({ ...draft, page: 1 });
        }}
      >
        <LineIcon name="search" size={18} />
        <label className="sr-only" htmlFor={SEARCH_FIELD_ID}>
          {t('search')}
        </label>
        <input
          ref={focusWhenAsked}
          id={SEARCH_FIELD_ID}
          type="search"
          className="mu-input"
          placeholder={t('search')}
          maxLength={200}
          value={draft.q}
          onChange={(event) => {
            type(event.target.value);
          }}
        />
        <button type="submit" aria-label={t('search')}>
          <LineIcon name="arrow" size={18} />
        </button>
      </form>
      <div className="catalog-sort">
        <label className="sr-only" htmlFor="filter-sort">
          {t('sort')}
        </label>
        <select
          id="filter-sort"
          className="mu-input"
          value={draft.sort}
          onChange={(event) => {
            const sort = PRODUCT_SORTS.find((value) => value === event.target.value);
            if (sort) change({ ...draft, sort });
          }}
        >
          {PRODUCT_SORTS.map((value) => (
            <option key={value} value={value}>
              {t(value)}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
};
