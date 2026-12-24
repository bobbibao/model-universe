'use client';

import { Button, Checkbox, Input, Select } from '@mu/ui';
import type { SubmitEvent } from 'react';
import { isEnglish, type Locale } from '@/i18n/config';
import { useRouter } from '@/i18n/navigation';
import type { IFilterChoices } from '../data';
import { ASSEMBLY_STATES, catalogQueryString, type ICatalogSearch, parseCatalogSearch, PRODUCT_SORTS } from '../search';

interface ICatalogFiltersIslandProps {
  readonly locale: Locale;
  /** The page the filters belong to: the whole shop or one category. */
  readonly path: string;
  readonly search: ICatalogSearch;
  readonly choices: IFilterChoices;
}

interface IChoice {
  readonly value: string;
  readonly label: string;
}

const TEXTS = {
  vi: {
    search: 'Tên, hãng hoặc mã mô hình',
    sort: 'Sắp xếp',
    sorts: {
      newest: 'Hàng mới nhất',
      price_asc: 'Giá tăng dần',
      price_desc: 'Giá giảm dần',
      name: 'Tên A–Z',
      best_selling: 'Bán chạy',
      rating: 'Đánh giá cao',
    },
    filters: 'Bộ lọc',
    condition: 'Tình trạng',
    assembly: 'Lắp ráp',
    states: {
      unassembled: 'Chưa lắp ráp',
      partially_assembled: 'Lắp ráp một phần',
      assembled: 'Đã lắp ráp',
      painted: 'Đã sơn / custom',
    },
    scale: 'Tỉ lệ',
    brand: 'Hãng sản xuất',
    minPrice: 'Giá tối thiểu',
    maxPrice: 'Giá tối đa',
    inStock: 'Đang có hàng',
    apply: 'Áp dụng bộ lọc',
    reset: 'Xóa bộ lọc',
  },
  en: {
    search: 'Name, brand or model code',
    sort: 'Sort by',
    sorts: {
      newest: 'Newest',
      price_asc: 'Price, low to high',
      price_desc: 'Price, high to low',
      name: 'Name A–Z',
      best_selling: 'Best selling',
      rating: 'Top rated',
    },
    filters: 'Filters',
    condition: 'Condition',
    assembly: 'Assembly',
    states: {
      unassembled: 'Unbuilt',
      partially_assembled: 'Partly built',
      assembled: 'Built',
      painted: 'Painted / custom',
    },
    scale: 'Scale',
    brand: 'Brand',
    minPrice: 'Lowest price',
    maxPrice: 'Highest price',
    inStock: 'In stock',
    apply: 'Apply filters',
    reset: 'Clear filters',
  },
} as const;

const FilterGroup = ({
  name,
  title,
  choices,
  chosen,
}: {
  readonly name: string;
  readonly title: string;
  readonly choices: readonly IChoice[];
  readonly chosen: readonly string[];
}) => {
  if (choices.length === 0) return null;
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-medium text-ink">{title}</legend>
      <div className="max-h-52 space-y-1 overflow-y-auto">
        {choices.map(({ value, label }) => (
          <Checkbox key={value} name={name} value={value} label={label} defaultChecked={chosen.includes(value)} />
        ))}
      </div>
    </fieldset>
  );
};

const toChoices = (values: readonly string[]): IChoice[] => values.map((value) => ({ value, label: value }));

export const CatalogFiltersIsland = ({ locale, path, search, choices }: ICatalogFiltersIslandProps) => {
  const router = useRouter();
  const isEn = isEnglish(locale);
  const texts = TEXTS[isEn ? 'en' : 'vi'];
  const currentQuery = catalogQueryString({ ...search, page: 1 });

  const applyFilters = (event: SubmitEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const valuesOf = (name: string): string[] =>
      form.getAll(name).filter((value): value is string => typeof value === 'string');
    const names = ['q', 'sort', 'brand', 'scale', 'condition', 'assemblyState', 'minPrice', 'maxPrice', 'inStock'];
    const chosen = parseCatalogSearch(Object.fromEntries(names.map((name) => [name, valuesOf(name)])));
    // What the form does not offer comes from the link that opened the page.
    const { category, conditionNodeIds, isOutletOnly } = search;
    const query = catalogQueryString({ ...chosen, category, conditionNodeIds, isOutletOnly });
    router.push(query ? `${path}?${query}` : path);
  };

  return (
    <form
      // The fields start again from the address after every change of it.
      key={currentQuery}
      onSubmit={applyFilters}
      role="search"
      className="mb-6 rounded-card border border-ivory-line bg-surface p-4 shadow-mu-sm"
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_14rem_auto]">
        <Input
          type="search"
          name="q"
          defaultValue={search.q}
          maxLength={200}
          aria-label={texts.search}
          placeholder={texts.search}
        />
        <Select
          name="sort"
          defaultValue={search.sort}
          aria-label={texts.sort}
          options={PRODUCT_SORTS.map((value) => ({ value, label: texts.sorts[value] }))}
        />
        <Button type="submit" variant="primary">
          {texts.apply}
        </Button>
      </div>
      <details className="mt-3" open={currentQuery !== '' && !/^(q|sort)=[^&]*$/.test(currentQuery)}>
        <summary className="inline-flex min-h-11 cursor-pointer items-center text-sm font-medium text-brand">
          {texts.filters}
        </summary>
        <div className="mt-2 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          <FilterGroup
            name="condition"
            title={texts.condition}
            chosen={search.condition}
            choices={choices.conditionTypes.map(({ key, nameEn, nameVi }) => ({
              value: key,
              label: isEn ? nameEn : nameVi,
            }))}
          />
          <FilterGroup
            name="assemblyState"
            title={texts.assembly}
            chosen={search.assemblyState}
            choices={ASSEMBLY_STATES.map((value) => ({ value, label: texts.states[value] }))}
          />
          <FilterGroup name="scale" title={texts.scale} chosen={search.scale} choices={toChoices(choices.scales)} />
          <FilterGroup name="brand" title={texts.brand} chosen={search.brand} choices={toChoices(choices.brandNames)} />
        </div>
        <div className="mt-5 grid grid-cols-1 items-center gap-3 sm:grid-cols-3">
          <Input
            type="number"
            name="minPrice"
            min={0}
            defaultValue={search.minPrice}
            aria-label={`${texts.minPrice} (VND)`}
            placeholder={`${texts.minPrice} (VND)`}
          />
          <Input
            type="number"
            name="maxPrice"
            min={0}
            defaultValue={search.maxPrice}
            aria-label={`${texts.maxPrice} (VND)`}
            placeholder={`${texts.maxPrice} (VND)`}
          />
          <Checkbox name="inStock" value="true" label={texts.inStock} defaultChecked={search.inStock} />
        </div>
      </details>
      {currentQuery !== '' ? (
        <Button
          type="button"
          variant="ghost"
          className="mt-2"
          onClick={() => {
            router.push(path);
          }}
        >
          {texts.reset}
        </Button>
      ) : null}
    </form>
  );
};
