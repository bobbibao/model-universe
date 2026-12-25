import {
  Badge,
  DataTable,
  FilterBar,
  formatDateTime,
  type IDataTableColumn,
  ListPage,
  Money,
  SearchBox,
  Select,
  StatusBadge,
} from '@mu/ui';
import { Link, type LoaderFunctionArgs, useLoaderData, useNavigation, useSearchParams } from 'react-router';
import {
  CONDITION_CASE_STATUS_LABELS,
  isConditionCasePending,
  loadPawns,
  PAWN_STATUS_LABELS,
  PAWN_STATUS_LOOKS,
  type PawnRow,
  type PawnStatus,
} from '../utils/pawn';

const ALL = 'all';
const STATUSES = Object.keys(PAWN_STATUS_LABELS) as PawnStatus[];
const OVERDUE_FILTERS = ['all', 'overdue', 'disputed'] as const;
type AttentionFilter = (typeof OVERDUE_FILTERS)[number];

const ATTENTION_LABELS: Readonly<Record<AttentionFilter, string>> = {
  all: 'Tất cả hợp đồng',
  overdue: 'Quá hạn',
  disputed: 'Đang tranh chấp',
};

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const search = new URL(request.url).searchParams;
  const status = STATUSES.find((known) => known === search.get('status'));
  const attention = OVERDUE_FILTERS.find((known) => known === search.get('attention')) ?? 'all';
  const queryText = search.get('q')?.trim() ?? '';
  const all = await loadPawns();
  const needle = queryText.toLocaleLowerCase('vi');
  const items = all.filter((row) => {
    if (status && row.status !== status) return false;
    if (attention === 'overdue' && !row.isOverdue) return false;
    if (attention === 'disputed' && !row.governance.disputed) return false;
    if (!needle) return true;
    const haystack = [
      row.code,
      row.asset.name,
      row.asset.modelCode,
      row.contractReference ?? '',
      row.custodyReference ?? '',
    ]
      .join(' ')
      .toLocaleLowerCase('vi');
    return haystack.includes(needle);
  });
  return { status, attention, queryText, items, total: all.length };
};

const COLUMNS: readonly IDataTableColumn<PawnRow>[] = [
  {
    key: 'code',
    header: 'Hợp đồng',
    isEssential: true,
    className: 'whitespace-nowrap',
    render: ({ id, code, createdAt }) => (
      <>
        <Link to={`/pawn/${id}`} className="font-medium hover:underline">
          {code}
        </Link>
        <span className="block text-xs text-muted dark:text-bodydark">{formatDateTime(createdAt)}</span>
      </>
    ),
  },
  {
    key: 'asset',
    header: 'Tài sản cầm cố',
    isEssential: true,
    className: 'min-w-52',
    render: ({ asset, contractReference, custodyReference }) => (
      <div>
        <span className="font-medium">{asset.name}</span>
        <span className="block text-xs text-muted dark:text-bodydark">
          {asset.modelCode}
          {contractReference ? ` · HĐ ${contractReference}` : ''}
          {custodyReference ? ` · Lưu giữ ${custodyReference}` : ''}
        </span>
      </div>
    ),
  },
  {
    key: 'status',
    header: 'Trạng thái',
    isEssential: true,
    render: (row) => (
      <div className="flex flex-col items-start gap-1">
        <StatusBadge status={PAWN_STATUS_LOOKS[row.status]} label={PAWN_STATUS_LABELS[row.status]} />
        {row.isOverdue ? <Badge tone="danger">Quá hạn</Badge> : null}
        {row.governance.disputed ? <Badge tone="danger">Đang tranh chấp</Badge> : null}
        {isConditionCasePending(row) && row.conditionCaseStatus ? (
          <Badge tone="warning">{CONDITION_CASE_STATUS_LABELS[row.conditionCaseStatus]}</Badge>
        ) : null}
      </div>
    ),
  },
  {
    key: 'principal',
    header: 'Tiền cầm / Hạn chuộc',
    className: 'text-right',
    render: ({ terms, dueAt }) => (
      <div className="text-right">
        {terms ? (
          <Money amountVnd={terms.principalVnd} size="sm" />
        ) : (
          <span className="text-xs text-muted dark:text-bodydark">Chờ định giá</span>
        )}
        {dueAt ? (
          <span className="block text-xs text-muted dark:text-bodydark">Hạn {formatDateTime(dueAt)}</span>
        ) : null}
      </div>
    ),
  },
];

export const Page = () => {
  const { status, attention, queryText, items, total } = useLoaderData<typeof loader>();
  const [, setSearch] = useSearchParams();
  const isLoading = useNavigation().state === 'loading';

  const show = (next: {
    readonly status: PawnStatus | undefined;
    readonly attention: AttentionFilter;
    readonly q: string;
  }): void => {
    setSearch({
      ...(next.status && { status: next.status }),
      ...(next.attention !== 'all' && { attention: next.attention }),
      ...(next.q.trim() && { q: next.q.trim() }),
    });
  };

  return (
    <ListPage
      title="Lưu giữ cầm cố"
      subtitle={`${items.length} / ${total} hợp đồng`}
      filters={
        <FilterBar className="border-0 bg-transparent p-0 shadow-none dark:bg-transparent">
          <SearchBox
            value={queryText}
            onValueChange={(value) => {
              show({ status, attention, q: value });
            }}
            placeholder="Tìm mã hợp đồng, tên mô hình, mã lưu giữ…"
            aria-label="Tìm hợp đồng cầm cố"
            className="sm:w-72"
          />
          <Select
            aria-label="Cần chú ý"
            className="sm:w-44"
            value={attention}
            options={OVERDUE_FILTERS.map((value) => ({ value, label: ATTENTION_LABELS[value] }))}
            onValueChange={(value) => {
              show({ status, attention: OVERDUE_FILTERS.find((known) => known === value) ?? 'all', q: queryText });
            }}
          />
          <Select
            aria-label="Trạng thái"
            className="sm:w-56"
            value={status ?? ALL}
            options={[
              { value: ALL, label: 'Tất cả trạng thái' },
              ...STATUSES.map((value) => ({ value, label: PAWN_STATUS_LABELS[value] })),
            ]}
            onValueChange={(value) => {
              show({ status: STATUSES.find((known) => known === value), attention, q: queryText });
            }}
          />
        </FilterBar>
      }
    >
      <DataTable
        columns={COLUMNS}
        data={items}
        rowKey={({ id }) => id}
        isLoading={isLoading}
        emptyText="Không có hợp đồng cầm cố nào phù hợp."
        storageKey="admin-pawn"
        labels={{ tableRegion: 'Danh sách hợp đồng cầm cố', recordCount: (count) => `${count} hợp đồng` }}
      />
    </ListPage>
  );
};
