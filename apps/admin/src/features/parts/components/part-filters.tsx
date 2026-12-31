import { FilterBar, type IActiveFilterChip, Select } from '@mu/ui';
import { useSearchText } from '../../../hooks/use-search-text';
import {
  categoryOptions,
  conditionOptions,
  type PartCategory,
  type PartCondition,
  type ShownStatus,
  STATUSES,
} from '../utils/part';
import type { IPartQuery } from '../utils/part-query';

const ALL = 'all';
const STATUS_OPTIONS = (Object.keys(STATUSES) as ShownStatus[]).map((value) => ({
  value,
  label: STATUSES[value].label,
}));

interface IPartFiltersProps {
  readonly query: IPartQuery;
  readonly categories: readonly PartCategory[];
  readonly conditions: readonly PartCondition[];
  readonly isLoading: boolean;
  readonly onChange: (change: Partial<IPartQuery>) => void;
}

export const PartFilters = ({ query, categories, conditions, isLoading, onChange }: IPartFiltersProps) => {
  const [text, setText] = useSearchText(query.q, (q) => {
    onChange({ q });
  });
  const { categoryId, conditionId, status } = query;
  const filters = [
    {
      ...{ id: 'categoryId', group: 'Danh mục', all: 'Mọi danh mục', value: categoryId?.toString() },
      options: categoryOptions(categories, categoryId === undefined ? [] : [categoryId]),
      change: (value: string | undefined): Partial<IPartQuery> => ({ categoryId: value ? Number(value) : undefined }),
    },
    {
      ...{ id: 'conditionId', group: 'Tình trạng', all: 'Mọi tình trạng', value: conditionId?.toString() },
      options: conditionOptions(conditions, conditionId),
      change: (value: string | undefined): Partial<IPartQuery> => ({ conditionId: value ? Number(value) : undefined }),
    },
    {
      ...{ id: 'status', group: 'Trạng thái', all: 'Mọi trạng thái', value: status as string | undefined },
      options: STATUS_OPTIONS,
      change: (value: string | undefined): Partial<IPartQuery> => ({
        status: STATUS_OPTIONS.find((option) => option.value === value)?.value,
      }),
    },
  ];
  const chips: readonly IActiveFilterChip[] = filters.flatMap(({ id, group, value, options, change }) =>
    value === undefined
      ? []
      : {
          ...{ id, group, label: options.find((option) => option.value === value)?.label ?? value },
          onRemove: () => {
            onChange(change(undefined));
          },
        },
  );

  return (
    <FilterBar
      className="border-0 bg-transparent p-0 shadow-none dark:bg-transparent"
      searchValue={text}
      onSearchChange={setText}
      searchPlaceholder="Tìm theo tên, SKU, danh mục hoặc mô hình…"
      isSearchLoading={isLoading}
      activeFilters={chips}
      onClearAll={() => {
        onChange({ categoryId: undefined, conditionId: undefined, status: undefined });
      }}
    >
      {filters.map(({ id, group, all, value, options, change }) => (
        <Select
          key={id}
          aria-label={group}
          className="sm:w-48"
          value={value ?? ALL}
          options={[{ value: ALL, label: all }, ...options]}
          onValueChange={(next) => {
            onChange(change(next === ALL ? undefined : next));
          }}
        />
      ))}
    </FilterBar>
  );
};
