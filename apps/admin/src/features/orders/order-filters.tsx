import { FilterBar, Select, useDebouncedValue } from '@mu/ui';
import { useEffect, useEffectEvent, useState } from 'react';
import { ATTENTION_OPTIONS, CHANNEL_OPTIONS, type IOrderQuery, NO_FILTERS, STATUS_OPTIONS } from './order-query';

const SEARCH_DELAY_MS = 400;
const ALL = 'all';

interface IOrderFiltersProps {
  readonly query: IOrderQuery;
  readonly isLoading: boolean;
  readonly onChange: (change: Partial<IOrderQuery>) => void;
}

export const OrderFilters = ({ query, isLoading, onChange }: IOrderFiltersProps) => {
  const [text, setText] = useState(query.q);
  const wanted = useDebouncedValue(text.trim(), SEARCH_DELAY_MS);
  const search = useEffectEvent((q: string) => {
    if (q !== query.q) onChange({ q });
  });
  useEffect(() => {
    search(wanted);
  }, [wanted]);

  const filters = [
    { key: 'status', label: 'Trạng thái đơn', all: 'Mọi trạng thái', options: STATUS_OPTIONS },
    { key: 'channel', label: 'Kênh bán', all: 'Mọi kênh bán', options: CHANNEL_OPTIONS },
    { key: 'attention', label: 'Cần xử lý', all: 'Mọi đơn', options: ATTENTION_OPTIONS },
  ] as const;

  return (
    <FilterBar
      className="border-0 bg-transparent p-0 shadow-none dark:bg-transparent"
      searchValue={text}
      onSearchChange={setText}
      searchPlaceholder="Tìm mã đơn, tên, số điện thoại…"
      isSearchLoading={isLoading}
      activeFilters={filters.flatMap(({ key, label, options }) => {
        const option = options.find(({ value }) => value === query[key]);
        const onRemove = (): void => {
          onChange({ [key]: undefined });
        };
        return option ? [{ id: key, group: label, label: option.label, onRemove }] : [];
      })}
      onClearAll={() => {
        setText('');
        onChange(NO_FILTERS);
      }}
    >
      {filters.map(({ key, label, all, options }) => (
        <Select
          key={key}
          aria-label={label}
          className="sm:w-44"
          value={query[key] ?? ALL}
          options={[{ value: ALL, label: all }, ...options]}
          onValueChange={(value) => {
            onChange({ [key]: options.find((option) => option.value === value)?.value });
          }}
        />
      ))}
    </FilterBar>
  );
};
