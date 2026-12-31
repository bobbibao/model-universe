import { useTranslations } from 'next-intl';
import { type ReactNode, useEffect, useEffectEvent, useRef } from 'react';
import { LineIcon } from '@/components/icons/line-icon';
import type { IAddressFilters, IAddressSearch } from '@/hooks/use-address-filters';
import { type ProductSort, SEARCH_FIELD_ID } from '../utils/search';

interface ISortedSearch<TSort extends ProductSort> extends IAddressSearch {
  readonly sort: TSort;
}

export interface ICatalogToolbarProps<TSort extends ProductSort, TSearch extends ISortedSearch<TSort>> {
  readonly filters: IAddressFilters<TSearch>;
  readonly sorts: readonly TSort[];
  /** What can be looked for. */
  readonly searchLabel: string;
  /** Under the field, such as suggestions. */
  readonly children?: ReactNode;
}

/** The words are sent with Enter or the arrow, another order works at once. */
export const CatalogToolbar = <TSort extends ProductSort, TSearch extends ISortedSearch<TSort>>({
  filters: { draft, type, change, open },
  sorts,
  searchLabel,
  children,
}: ICatalogToolbarProps<TSort, TSearch>) => {
  const t = useTranslations('catalog');
  const field = useRef<HTMLInputElement>(null);

  // On a slow phone a visitor types before the scripts are there. The words are taken over; before that, the browser
  // sends the form by itself, which is why the field has a name.
  const takeOver = useEffectEvent((): void => {
    if (!field.current) return;
    if (field.current.value !== draft.q) type(field.current.value);
    if (location.hash === `#${SEARCH_FIELD_ID}`) field.current.focus();
  });
  useEffect(() => {
    takeOver();
  }, []);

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
          {searchLabel}
        </label>
        <input
          ref={field}
          id={SEARCH_FIELD_ID}
          type="search"
          name="q"
          className="mu-input"
          placeholder={searchLabel}
          maxLength={200}
          value={draft.q}
          onChange={(event) => {
            type(event.target.value);
          }}
        />
        <button type="submit" aria-label={searchLabel}>
          <LineIcon name="arrow" size={18} />
        </button>
        {children}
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
            const sort = sorts.find((value) => value === event.target.value);
            if (sort) change({ ...draft, sort });
          }}
        >
          {sorts.map((value: ProductSort) => (
            <option key={value} value={value}>
              {t(value)}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
};
