'use client';

import { formatVnd } from '@mu/ui';
import { useLocale, useTranslations } from 'next-intl';
import { isEnglish, type Locale } from '@/i18n/config';
import { conditionLabel } from '../condition-label';
import type { IFilterChoices, PublicCategory } from '../data';
import type { ICatalogSearch } from '../search';

interface IChip {
  readonly key: string;
  readonly label: string;
  /** The search without it. */
  readonly without: ICatalogSearch;
}

export interface IAppliedFiltersProps {
  readonly search: ICatalogSearch;
  readonly choices: IFilterChoices;
  readonly categories: readonly PublicCategory[];
  readonly onChange: (search: ICatalogSearch) => void;
  readonly onReset: () => void;
}

const useChips = ({ search, choices, categories }: IAppliedFiltersProps): readonly IChip[] => {
  const t = useTranslations('catalog');
  const locale: Locale = isEnglish(useLocale()) ? 'en' : 'vi';
  const { q, category, brand, scale, condition, assemblyState, conditionNodeIds, minPrice, maxPrice } = search;
  const typeOf = (key: string) => choices.conditionTypes.find((type) => type.key === key);
  const typeLabel = (key: string): string => typeOf(key)?.[locale === 'en' ? 'nameEn' : 'nameVi'] ?? key;
  const chip = (key: string, label: string, change: Partial<ICatalogSearch>): IChip => ({
    key,
    label,
    without: { ...search, ...change },
  });
  const chipsOf = <TValue extends number | string>(
    key: 'assemblyState' | 'brand' | 'condition' | 'conditionNodeIds' | 'scale',
    values: readonly TValue[],
    labelOf: (value: TValue) => string,
  ): readonly IChip[] =>
    values.map((value) =>
      chip(`${key}-${String(value)}`, labelOf(value), { [key]: values.filter((other) => other !== value) }),
    );

  return [
    ...(q ? [chip('q', `“${q}”`, { q: '' })] : []),
    ...(category
      ? [chip('category', categories.find(({ slug }) => slug === category)?.name ?? category, { category: '' })]
      : []),
    ...chipsOf('brand', brand, String),
    ...chipsOf('scale', scale, String),
    ...chipsOf('condition', condition, typeLabel),
    ...chipsOf('assemblyState', assemblyState, t),
    ...chipsOf(
      'conditionNodeIds',
      conditionNodeIds,
      (id) => conditionLabel(id, choices.conditionNodes, locale) || `#${String(id)}`,
    ),
    ...(minPrice ? [chip('minPrice', `≥ ${formatVnd(minPrice, locale)}`, { minPrice: undefined })] : []),
    ...(maxPrice === undefined ? [] : [chip('maxPrice', `≤ ${formatVnd(maxPrice, locale)}`, { maxPrice: undefined })]),
    ...(search.inStock ? [chip('inStock', t('inStock'), { inStock: false })] : []),
    ...(search.isOutletOnly ? [chip('outletOnly', 'Outlet', { isOutletOnly: false })] : []),
  ];
};

/** What the address asks for, never the words still being typed. */
export const AppliedFilters = (props: IAppliedFiltersProps) => {
  const t = useTranslations('commerceUX');
  const chips = useChips(props);
  if (chips.length === 0) return null;
  return (
    <div className="catalog-applied" role="group" aria-label={t('appliedFilters')}>
      {chips.map(({ key, label, without }) => (
        <button
          type="button"
          key={key}
          onClick={() => {
            props.onChange({ ...without, page: 1 });
          }}
          aria-label={t('removeFilter', { name: label })}
        >
          {label}
          <span aria-hidden="true">×</span>
        </button>
      ))}
      <button type="button" className="catalog-clear" onClick={props.onReset}>
        {t('clearFilters')}
      </button>
    </div>
  );
};
