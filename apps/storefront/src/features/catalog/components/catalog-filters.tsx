'use client';

import { useLocale, useTranslations } from 'next-intl';
import { FilterMultiSelect } from '@/components/filter-multi-select';
import { isEnglish } from '@/i18n/config';
import { conditionLabel } from '../utils/condition-label';
import type { IFilterChoices } from '../utils/data';
import { ASSEMBLY_STATES, type ICatalogSearch } from '../utils/search';
import { PriceRange } from './price-range';

const ITEM_TYPES = [
  { value: 'new', label: 'New' },
  { value: 'preowned', label: '2hand' },
] as const;

export interface ICatalogFiltersProps {
  readonly search: ICatalogSearch;
  readonly choices: IFilterChoices;
  readonly priceLimitVnd: number;
  readonly onChange: (search: ICatalogSearch) => void;
}

const toOptions = (values: readonly string[]) => values.map((value) => ({ value, label: value }));

/** Every choice works at once. */
export const CatalogFilters = ({ search, choices, priceLimitVnd, onChange }: ICatalogFiltersProps) => {
  const t = useTranslations('catalog');
  const uiLocale = isEnglish(useLocale()) ? 'en' : 'vi';
  const { conditionNodes, brandNames, scales } = choices;
  const update = (change: Partial<ICatalogSearch>): void => {
    onChange({ ...search, ...change });
  };
  return (
    <div className="mu-filter catalog-filters" role="group" aria-label={t('filters')}>
      <div className="catalog-sidebar-heading">
        <h2>{t('filters')}</h2>
        <label className="catalog-stock-toggle">
          <input
            type="checkbox"
            checked={search.inStock}
            onChange={(event) => {
              update({ inStock: event.target.checked });
            }}
          />
          <span>{t('inStock')}</span>
        </label>
      </div>
      <div className="catalog-filter-grid">
        <FilterMultiSelect
          label={t('itemType')}
          options={ITEM_TYPES}
          values={search.condition}
          onChange={(condition) => {
            update({ condition });
          }}
        />
        <FilterMultiSelect
          label={t('conditions')}
          options={conditionNodes
            .filter(({ selectable, isActive }) => selectable && isActive)
            .map(({ id }) => ({ value: String(id), label: conditionLabel(id, conditionNodes, uiLocale) }))}
          values={search.conditionNodeIds.map(String)}
          onChange={(ids) => {
            update({ conditionNodeIds: ids.map(Number) });
          }}
        />
        <FilterMultiSelect
          label={t('brand')}
          options={toOptions(brandNames)}
          values={search.brand}
          onChange={(brand) => {
            update({ brand });
          }}
        />
        <FilterMultiSelect
          label={t('scale')}
          options={toOptions(scales)}
          values={search.scale}
          onChange={(scale) => {
            update({ scale });
          }}
        />
        <FilterMultiSelect
          label={t('assembly')}
          options={ASSEMBLY_STATES.map((value) => ({ value, label: t(value) }))}
          values={search.assemblyState}
          onChange={(states) => {
            update({ assemblyState: ASSEMBLY_STATES.filter((state) => states.includes(state)) });
          }}
        />
        <PriceRange
          minPrice={search.minPrice ?? 0}
          maxPrice={search.maxPrice ?? priceLimitVnd}
          limitVnd={priceLimitVnd}
          onChange={(field, priceVnd) => {
            update({ [field]: priceVnd });
          }}
        />
      </div>
    </div>
  );
};
