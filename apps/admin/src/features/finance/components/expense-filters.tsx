import { FilterBar, Select } from '@mu/ui';
import { useOutletContext } from 'react-router';
import { useSearchText } from '../../../hooks/use-search-text';
import type { IAdminSession } from '../../session/utils/session';
import { CATEGORY_LABELS, GROUP_LABELS, optionsOf, PAYMENT_LABELS } from '../utils/cost';
import type { IFinanceQuery } from '../utils/finance-query';

const ALL = 'all';

interface IChoiceProps<TValue extends string> {
  readonly label: string;
  readonly allLabel: string;
  readonly options: readonly { readonly value: TValue; readonly label: string }[];
  readonly value: TValue | undefined;
  readonly onChange: (value: TValue | undefined) => void;
}

const Choice = <TValue extends string>({ label, allLabel, options, value, onChange }: IChoiceProps<TValue>) => (
  <Select
    aria-label={label}
    className="sm:w-48"
    value={value ?? ALL}
    options={[{ value: ALL, label: allLabel }, ...options]}
    onValueChange={(next) => {
      onChange(options.find((option) => option.value === next)?.value);
    }}
  />
);

interface IExpenseFiltersProps {
  readonly query: IFinanceQuery;
  readonly isLoading: boolean;
  readonly onChange: (change: Partial<IFinanceQuery>) => void;
}

export const ExpenseFilters = ({ query, isLoading, onChange }: IExpenseFiltersProps) => {
  const { id: ownId } = useOutletContext<IAdminSession>();
  const [text, setText] = useSearchText(query.q, (q) => {
    onChange({ q });
  });
  const people = [...new Set([ownId, query.by ?? ownId])].map((id) => ({
    value: String(id),
    label: id === ownId ? 'Tôi ghi' : `Tài khoản #${id}`,
  }));
  return (
    <FilterBar
      className="mb-3 border-0 bg-transparent p-0 shadow-none dark:bg-transparent"
      searchValue={text}
      onSearchChange={setText}
      searchPlaceholder="Tên khoản, nội dung, mã chứng từ"
      isSearchLoading={isLoading}
    >
      <Choice
        label="Nhóm chi"
        allLabel="Mọi nhóm chi"
        options={optionsOf(GROUP_LABELS)}
        value={query.group}
        onChange={(group) => {
          onChange({ group });
        }}
      />
      <Choice
        label="Phân loại chi phí"
        allLabel="Mọi phân loại"
        options={optionsOf(CATEGORY_LABELS)}
        value={query.category}
        onChange={(category) => {
          onChange({ category });
        }}
      />
      <Choice
        label="Lọc theo cách trả tiền"
        allLabel="Mọi cách trả tiền"
        options={optionsOf(PAYMENT_LABELS)}
        value={query.method}
        onChange={(method) => {
          onChange({ method });
        }}
      />
      <Choice
        label="Người ghi"
        allLabel="Mọi người ghi"
        options={people}
        value={query.by === undefined ? undefined : String(query.by)}
        onChange={(by) => {
          onChange({ by: by === undefined ? undefined : Number(by) });
        }}
      />
    </FilterBar>
  );
};
