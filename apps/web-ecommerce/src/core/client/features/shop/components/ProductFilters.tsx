'use client';
import { useLocale, useTranslations } from 'next-intl';
import { useConditionTree } from '@/shared/client/hooks/useConditionTree';
import { conditionPath } from '@/shared/condition-tree';
import { useEffect, useState, type CSSProperties } from 'react';
import { ASSEMBLY_STATES } from '@/shared/gunpla';
import { formatVND } from '@/shared/server/utils/utils';
import type { Category, ProductSort } from '@/shared/types/product';
import FilterMultiSelect from '@/components/FormElements/FilterMultiSelect';
export interface ProductFilterValues {
  assemblyState: string[];
  q: string;
  category: string;
  scale: string[];
  condition: string[];
  conditionNodeIds?: string[];
  brand: string[];
  minPrice: number;
  maxPrice?: number;
  inStock: boolean;
  outletOnly: boolean;
  sort: ProductSort | '';
}
export const SORT_OPTIONS: { value: ProductSort; label: string }[] = [
  'newest',
  'price_asc',
  'price_desc',
  'name',
  'best_selling',
  'rating',
].map((value) => ({ value: value as ProductSort, label: value }));
interface Props {
  values: ProductFilterValues;
  categories: Category[];
  brands: string[];
  scales: string[];
  priceLimit: number;
  onChange: (values: ProductFilterValues) => void;
}
// Categories are not offered to customers for now (the catalogue is uncategorized); a category link still filters.
export default function ProductFilters({ values: draft, brands, scales, priceLimit, onChange }: Props) {
  const values = { ...draft, maxPrice: draft.maxPrice ?? priceLimit };
  const t = useTranslations('catalog');
  const tree = useConditionTree();
  const locale = useLocale();
  const [priceInputs, setPriceInputs] = useState({
    minPrice: String(values.minPrice),
    maxPrice: String(values.maxPrice),
  });
  useEffect(() => {
    setPriceInputs({ minPrice: String(values.minPrice), maxPrice: String(values.maxPrice) });
  }, [values.minPrice, values.maxPrice]);
  const update = <K extends keyof ProductFilterValues>(key: K, value: ProductFilterValues[K]) =>
    onChange({ ...draft, [key]: value });
  const price = (field: 'minPrice' | 'maxPrice', value: number) => {
    const bounded = Math.max(0, Math.min(priceLimit, Math.round(value)));
    const next = field === 'minPrice' ? Math.min(bounded, values.maxPrice) : Math.max(bounded, values.minPrice);
    update(field, next);
    return next;
  };
  const typePrice = (field: 'minPrice' | 'maxPrice', text: string) => {
    setPriceInputs((current) => ({ ...current, [field]: text }));
    const number = Number(text);
    if (
      text !== '' &&
      Number.isSafeInteger(number) &&
      number >= 0 &&
      number <= priceLimit &&
      (field === 'minPrice' ? number <= values.maxPrice : number >= values.minPrice)
    )
      update(field, number);
  };
  const finishPrice = (field: 'minPrice' | 'maxPrice') => {
    const next = price(field, Number(priceInputs[field]));
    setPriceInputs((current) => ({ ...current, [field]: String(next) }));
  };
  const select = (
    field: 'condition' | 'scale' | 'brand' | 'assemblyState',
    options: { value: string; label: string }[],
  ) => (
    <FilterMultiSelect
      key={field}
      label={field === 'condition' ? (locale === 'en' ? 'Item type' : 'Loại hàng') : t(field === 'assemblyState' ? 'assembly' : field)}
      options={options}
      values={values[field]}
      onChange={(next) => update(field, next)}
    />
  );
  return (
    <div className="mu-filter catalog-filters" role="group" aria-label={t('filters')}>
      <div className="catalog-sidebar-heading">
        <h2>{t('filters')}</h2>
        <label className="catalog-stock-toggle">
          <input
            type="checkbox"
            checked={values.inStock}
            onChange={(event) => update('inStock', event.target.checked)}
          />
          <span>{t('inStock')}</span>
        </label>
      </div>
      <div className="catalog-filter-grid">
        {select(
          'condition',
          [{ value: 'new', label: 'New' }, { value: 'preowned', label: '2hand' }],
        )}
        <FilterMultiSelect label={locale === 'en' ? 'Conditions' : 'Tình trạng'} options={tree.nodes.filter(node => node.selectable && node.isActive).map(node => ({ value: String(node.id), label: conditionPath(node.id, tree.nodes, locale === 'en') }))} values={values.conditionNodeIds ?? []} onChange={ids => update('conditionNodeIds', ids)} />
        {select(
          'brand',
          brands.map((value) => ({ value, label: value })),
        )}
        {select(
          'scale',
          scales.map((value) => ({ value, label: value })),
        )}
        {select(
          'assemblyState',
          ASSEMBLY_STATES.map((value) => ({ value, label: t(value) })),
        )}
        <fieldset className="catalog-price-range">
          <legend>{t('priceRange')}</legend>
          <div
            className="catalog-range-track"
            style={
              {
                '--range-start': `${priceLimit ? (values.minPrice / priceLimit) * 100 : 0}%`,
                '--range-end': `${priceLimit ? (values.maxPrice / priceLimit) * 100 : 100}%`,
              } as CSSProperties
            }
          >
            <input
              aria-label={t('minPrice')}
              id="filter-min-price"
              type="range"
              min="0"
              max={priceLimit}
              step="1"
              value={values.minPrice}
              disabled={!priceLimit}
              onChange={(event) => price('minPrice', Number(event.target.value))}
              aria-valuetext={formatVND(values.minPrice, locale)}
              aria-valuemax={values.maxPrice}
              style={{ zIndex: values.minPrice > priceLimit / 2 ? 3 : 2 }}
            />
            <input
              aria-label={t('maxPrice')}
              id="filter-price"
              type="range"
              min="0"
              max={priceLimit}
              step="1"
              value={values.maxPrice}
              disabled={!priceLimit}
              onChange={(event) => price('maxPrice', Number(event.target.value))}
              aria-valuetext={formatVND(values.maxPrice, locale)}
              aria-valuemin={values.minPrice}
            />
          </div>
          <div className="catalog-price-inputs">
            <label htmlFor="filter-min-price-input">
              {t('minPrice')}
              <input
                id="filter-min-price-input"
                type="number" inputMode="numeric"
                min="0"
                max={values.maxPrice}
                step="1"
                disabled={!priceLimit}
                value={priceInputs.minPrice}
                onChange={(event) => typePrice('minPrice', event.target.value)}
                onBlur={() => finishPrice('minPrice')}
              />
            </label>
            <span aria-hidden="true">→</span>
            <label htmlFor="filter-max-price-input">
              {t('maxPrice')}
              <input
                id="filter-max-price-input"
                type="number" inputMode="numeric"
                min={values.minPrice}
                max={priceLimit}
                step="1"
                disabled={!priceLimit}
                value={priceInputs.maxPrice}
                onChange={(event) => typePrice('maxPrice', event.target.value)}
                onBlur={() => finishPrice('maxPrice')}
              />
            </label>
          </div>
        </fieldset>
      </div>
    </div>
  );
}
