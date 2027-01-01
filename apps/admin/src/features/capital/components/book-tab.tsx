import { DataTable, type IDataTableColumn, Money, Select } from '@mu/ui';
import { Alert } from '../../../components/feedback/alert';
import { optionsOf, PAYMENT_LABELS } from '../../finance/utils/cost';
import { dayText } from '../../reports/utils/report';
import { type CapitalEntry, type CapitalKind, type CapitalPage, KIND_LABELS } from '../utils/capital';
import { PER_PAGE } from '../utils/capital-query';
import { reverseCapital } from '../utils/capital-writes';
import { ReasonForm } from './reason-form';

const ALL = 'all';

const COLUMNS: readonly IDataTableColumn<CapitalEntry>[] = [
  {
    key: 'effectiveOn',
    header: 'Ngày',
    isEssential: true,
    className: 'whitespace-nowrap',
    render: ({ id, effectiveOn, reversesId, isReversed }) => (
      <>
        {dayText(effectiveOn)}
        <span className="block text-xs text-muted dark:text-bodydark">
          #{id}
          {reversesId ? ` · đảo #${reversesId}` : isReversed ? ' · đã đảo' : ''}
        </span>
      </>
    ),
  },
  {
    key: 'kind',
    header: 'Khoản vốn',
    isEssential: true,
    className: 'min-w-44',
    render: ({ kind, contributor, note }) => (
      <>
        <span className="font-medium">{KIND_LABELS[kind]}</span> · {contributor}
        <span className="block text-xs text-muted wrap-anywhere dark:text-bodydark">{note}</span>
      </>
    ),
  },
  { key: 'paymentMethod', header: 'Cách chuyển', render: ({ paymentMethod }) => PAYMENT_LABELS[paymentMethod] },
  {
    key: 'amountVnd',
    header: 'Số tiền',
    isEssential: true,
    className: 'whitespace-nowrap',
    render: ({ amountVnd }) => <Money amountVnd={amountVnd} size="sm" />,
  },
];

interface IBookTabProps {
  readonly book: CapitalPage;
  readonly kind: CapitalKind | undefined;
  readonly isLoading: boolean;
  readonly onKindChange: (kind: CapitalKind | undefined) => void;
  readonly onPageChange: (page: number) => void;
  readonly onSaved: () => Promise<void>;
}

/** What the owner put into the shop and took back. */
export const BookTab = ({ book, kind, isLoading, onKindChange, onPageChange, onSaved }: IBookTabProps) => {
  const { items, page, total, hasOpening } = book;
  const actions: IDataTableColumn<CapitalEntry> = {
    key: 'actions',
    header: <span className="sr-only">Thao tác</span>,
    render: ({ id, reversesId, isReversed }) =>
      reversesId === null && !isReversed ? (
        <ReasonForm
          label="Đảo khoản này"
          ariaLabel={`Đảo khoản vốn #${id}`}
          done={`Đã đảo khoản vốn #${id}.`}
          reverse={(body, key) => reverseCapital(id, body, key)}
          onSaved={onSaved}
        />
      ) : null,
  };
  return (
    <div className="space-y-4">
      {hasOpening ? null : (
        <Alert tone="info">
          Chưa có vốn ban đầu. Hãy bấm Nhập vốn và chọn Vốn ban đầu để ghi tổng số đã góp trước đây.
        </Alert>
      )}
      <DataTable
        columns={[...COLUMNS, actions]}
        data={items}
        rowKey={({ id }) => id}
        isLoading={isLoading}
        emptyText="Không có khoản vốn nào trong kỳ."
        pagination={{ page, total, totalPages: Math.max(1, Math.ceil(total / PER_PAGE)) }}
        onPageChange={onPageChange}
        storageKey="admin-capital"
        labels={{ tableRegion: 'Sổ vốn góp', recordCount: (count) => `${count} khoản` }}
        actions={
          <Select
            aria-label="Loại khoản vốn"
            className="w-44"
            value={kind ?? ALL}
            options={[{ value: ALL, label: 'Mọi khoản vốn' }, ...optionsOf(KIND_LABELS)]}
            onValueChange={(next) => {
              onKindChange(optionsOf(KIND_LABELS).find(({ value }) => value === next)?.value);
            }}
          />
        }
      />
    </div>
  );
};
