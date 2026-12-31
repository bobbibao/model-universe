import { useLocale, useTranslations } from 'next-intl';
import { FilterChips, type IFilterChip } from '@/features/catalog/components/filter-chips';
import { useShopFormat } from '@/hooks/use-shop-format';
import { isEnglish } from '@/i18n/config';
import type { PartFilterChoices } from '../utils/data';
import { nameIn } from '../utils/labels';
import type { IPartSearch } from '../utils/search';

export interface IAppliedPartFiltersProps {
  readonly search: IPartSearch;
  readonly choices: PartFilterChoices;
  readonly onChange: (search: IPartSearch) => void;
  readonly onReset: () => void;
}

/** What the address asks for, never the words still being typed. */
export const AppliedPartFilters = ({ search, choices, onChange, onReset }: IAppliedPartFiltersProps) => {
  const t = useTranslations('parts');
  const locale = isEnglish(useLocale()) ? 'en' : 'vi';
  const { money } = useShopFormat();
  const { q, minPrice, maxPrice } = search;
  const chip = (key: string, label: string, change: Partial<IPartSearch>): IFilterChip<IPartSearch> => ({
    ...{ key, label },
    without: { ...search, ...change },
  });
  const chipsOf = (
    key: 'brand' | 'category' | 'condition' | 'model' | 'scale' | 'series',
    labelOf: (value: string) => string = String,
  ) =>
    search[key].map((value) =>
      chip(`${key}-${value}`, labelOf(value), { [key]: search[key].filter((other) => other !== value) }),
    );
  const categoryName = (slug: string): string => {
    const category = choices.categories.find((known) => known.slug === slug);
    return category ? nameIn(category, locale) : slug;
  };
  const conditionName = (key: string): string => {
    const condition = choices.conditions.find((known) => known.key === key);
    return condition ? nameIn(condition, locale) : key;
  };
  const chips = [
    ...(q ? [chip('q', `“${q}”`, { q: '' })] : []),
    ...chipsOf('category', categoryName),
    ...chipsOf('model', (code) => choices.models.find((model) => model.code === code)?.name ?? code),
    ...chipsOf('brand'),
    ...chipsOf('series'),
    ...chipsOf('scale'),
    ...chipsOf('condition', conditionName),
    ...(minPrice ? [chip('minPrice', `≥ ${money(minPrice)}`, { minPrice: undefined })] : []),
    ...(maxPrice === undefined ? [] : [chip('maxPrice', `≤ ${money(maxPrice)}`, { maxPrice: undefined })]),
    ...(search.inStock ? [chip('inStock', t('inStock'), { inStock: false })] : []),
    ...(search.onSale ? [chip('onSale', t('onSale'), { onSale: false })] : []),
  ];
  return <FilterChips chips={chips} onChange={onChange} onReset={onReset} />;
};
