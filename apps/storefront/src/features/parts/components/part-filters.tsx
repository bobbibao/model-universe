import { useLocale, useTranslations } from 'next-intl';
import { FilterMultiSelect } from '@/components/forms/filter-multi-select';
import { PriceRange } from '@/features/catalog/components/price-range';
import { isEnglish } from '@/i18n/config';
import type { PartFilterChoices } from '../utils/data';
import { categoryPath, nameIn } from '../utils/labels';
import type { IPartSearch } from '../utils/search';

export interface IPartFiltersProps {
  readonly search: IPartSearch;
  readonly choices: PartFilterChoices;
  readonly priceLimitVnd: number;
  readonly onChange: (search: IPartSearch) => void;
}

const toOptions = (values: readonly string[]) => values.map((value) => ({ value, label: value }));

/** Every choice works at once. */
export const PartFilters = ({ search, choices, priceLimitVnd, onChange }: IPartFiltersProps) => {
  const t = useTranslations('parts');
  const tCatalog = useTranslations('catalog');
  const locale = isEnglish(useLocale()) ? 'en' : 'vi';
  const { categories, models, brandNames, series, scales, conditions } = choices;
  const update = (change: Partial<IPartSearch>): void => {
    onChange({ ...search, ...change });
  };
  const lists = [
    ['category', t('category'), categories.map((one) => [one.slug, categoryPath(one, categories, locale)] as const)],
    ['model', t('model'), models.map(({ code, name }) => [code, name] as const)],
    ['condition', tCatalog('condition'), conditions.map((one) => [one.key, nameIn(one, locale)] as const)],
  ] as const;
  const texts = [
    ['brand', tCatalog('brand'), brandNames],
    ['series', t('series'), series],
    ['scale', tCatalog('scale'), scales],
  ] as const;
  const fields = [
    ...lists.map(([key, label, options]) => ({
      ...{ key, label },
      options: options.map(([value, text]) => ({ value, label: text })),
    })),
    ...texts.map(([key, label, values]) => ({ key, label, options: toOptions(values) })),
  ];

  return (
    <div className="mu-filter catalog-filters" role="group" aria-label={tCatalog('filters')}>
      <div className="catalog-sidebar-heading">
        <h2>{tCatalog('filters')}</h2>
        {(['inStock', 'onSale'] as const).map((key) => (
          <label key={key} className="catalog-stock-toggle">
            <input
              type="checkbox"
              checked={search[key]}
              onChange={(event) => {
                update({ [key]: event.target.checked });
              }}
            />
            <span>{t(key)}</span>
          </label>
        ))}
      </div>
      <div className="catalog-filter-grid">
        {fields.map(({ key, label, options }) => (
          <FilterMultiSelect
            key={key}
            label={label}
            options={options}
            values={search[key]}
            onChange={(values) => {
              update({ [key]: values });
            }}
          />
        ))}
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
