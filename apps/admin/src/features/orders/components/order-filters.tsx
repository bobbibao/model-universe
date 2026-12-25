import { FilterBar, type ISelectOption, Select } from '@mu/ui';
import { MultiFilter } from '../../../components/filters/multi-filter';
import { useSearchText } from '../../../hooks/use-search-text';
import { ATTENTION_OPTIONS, CHANNEL_OPTIONS, type IOrderQuery, NO_FILTERS, STATUS_OPTIONS } from '../utils/order-query';

const ALL = 'all';

interface IOrderFiltersProps {
  readonly query: IOrderQuery;
  readonly isLoading: boolean;
  readonly onChange: (change: Partial<IOrderQuery>) => void;
}

export const OrderFilters = ({ query, isLoading, onChange }: IOrderFiltersProps) => {
  const [text, setText] = useSearchText(query.q, (q) => {
    onChange({ q });
  });

  const chipsOf = <TValue extends string>(
    key: 'status' | 'channel',
    group: string,
    options: readonly (ISelectOption & { readonly value: TValue })[],
    values: readonly TValue[],
  ) =>
    options
      .filter(({ value }) => values.includes(value))
      .map(({ value, label }) => ({
        ...{ id: `${key}-${value}`, group, label },
        onRemove: () => {
          onChange({ [key]: values.filter((known) => known !== value) });
        },
      }));
  const attention = ATTENTION_OPTIONS.find(({ value }) => value === query.attention);

  return (
    <FilterBar
      className="border-0 bg-transparent p-0 shadow-none dark:bg-transparent"
      searchValue={text}
      onSearchChange={setText}
      searchPlaceholder="Tìm mã đơn, tên, số điện thoại…"
      isSearchLoading={isLoading}
      activeFilters={[
        ...chipsOf('status', 'Trạng thái đơn', STATUS_OPTIONS, query.status),
        ...chipsOf('channel', 'Kênh bán', CHANNEL_OPTIONS, query.channel),
        ...(attention
          ? [
              {
                ...{ id: 'attention', group: 'Cần xử lý', label: attention.label },
                onRemove: () => {
                  onChange({ attention: undefined });
                },
              },
            ]
          : []),
      ]}
      onClearAll={() => {
        setText('');
        onChange(NO_FILTERS);
      }}
    >
      <MultiFilter
        label="Trạng thái đơn"
        allLabel="Mọi trạng thái"
        options={STATUS_OPTIONS}
        values={query.status}
        onChange={(status) => {
          onChange({ status });
        }}
      />
      <MultiFilter
        label="Kênh bán"
        allLabel="Mọi kênh bán"
        options={CHANNEL_OPTIONS}
        values={query.channel}
        onChange={(channel) => {
          onChange({ channel });
        }}
      />
      <Select
        aria-label="Cần xử lý"
        className="sm:w-44"
        value={query.attention ?? ALL}
        options={[{ value: ALL, label: 'Mọi đơn' }, ...ATTENTION_OPTIONS]}
        onValueChange={(value) => {
          onChange({ attention: ATTENTION_OPTIONS.find((option) => option.value === value)?.value });
        }}
      />
    </FilterBar>
  );
};
