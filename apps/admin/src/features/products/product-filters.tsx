import { FilterBar, type IActiveFilterChip, Select, useDebouncedValue } from '@mu/ui';
import { useEffect, useEffectEvent, useState } from 'react';
import type { Category } from '../categories/categories';
import { type IProductQuery, STATE_OPTIONS } from './product-query';

const SEARCH_DELAY_MS = 400;
const ALL = 'all';

interface IProductFiltersProps {
  readonly query: IProductQuery;
  readonly categories: readonly Category[];
  readonly stockLevels: readonly number[];
  readonly isLoading: boolean;
  readonly onChange: (change: Partial<IProductQuery>) => void;
}

export const ProductFilters = ({ query, categories, stockLevels, isLoading, onChange }: IProductFiltersProps) => {
  const [text, setText] = useState(query.q);
  const wanted = useDebouncedValue(text.trim(), SEARCH_DELAY_MS);
  const search = useEffectEvent((q: string) => {
    if (q !== query.q) onChange({ q });
  });
  useEffect(() => {
    search(wanted);
  }, [wanted]);

  const { categoryId, state, stock } = query;
  const chips: readonly (IActiveFilterChip | undefined)[] = [
    categoryId === undefined
      ? undefined
      : {
          id: 'category',
          group: 'Nhóm',
          label: categories.find(({ id }) => id === categoryId)?.name ?? `#${categoryId}`,
          onRemove: () => {
            onChange({ categoryId: undefined });
          },
        },
    state && {
      id: 'state',
      group: 'Trạng thái',
      label: STATE_OPTIONS.find(({ value }) => value === state)?.label ?? state,
      onRemove: () => {
        onChange({ state: undefined });
      },
    },
    stock === undefined
      ? undefined
      : {
          id: 'stock',
          group: 'Tồn kho',
          label: String(stock),
          onRemove: () => {
            onChange({ stock: undefined });
          },
        },
  ];

  return (
    <FilterBar
      className="border-0 bg-transparent p-0 shadow-none dark:bg-transparent"
      searchValue={text}
      onSearchChange={setText}
      searchPlaceholder="Tìm theo tên, thương hiệu hoặc SKU…"
      isSearchLoading={isLoading}
      activeFilters={chips.filter((chip) => chip !== undefined)}
      onClearAll={() => {
        onChange({ categoryId: undefined, state: undefined, stock: undefined });
      }}
    >
      <Select
        aria-label="Nhóm sản phẩm"
        className="sm:w-44"
        value={categoryId === undefined ? ALL : String(categoryId)}
        options={[
          { value: ALL, label: 'Tất cả nhóm' },
          ...categories.map(({ id, name }) => ({ value: String(id), label: name })),
        ]}
        onValueChange={(value) => {
          onChange({ categoryId: value === ALL ? undefined : Number(value) });
        }}
      />
      <Select
        aria-label="Trạng thái"
        className="sm:w-44"
        value={state ?? ALL}
        options={[{ value: ALL, label: 'Tất cả trạng thái' }, ...STATE_OPTIONS]}
        onValueChange={(value) => {
          onChange({ state: STATE_OPTIONS.find((option) => option.value === value)?.value });
        }}
      />
      <Select
        aria-label="Tồn kho"
        className="sm:w-44"
        value={stock === undefined ? ALL : String(stock)}
        options={[
          { value: ALL, label: 'Mọi mức tồn' },
          ...stockLevels.map((level) => ({ value: String(level), label: `Tồn ${level}` })),
        ]}
        onValueChange={(value) => {
          onChange({ stock: value === ALL ? undefined : Number(value) });
        }}
      />
    </FilterBar>
  );
};
