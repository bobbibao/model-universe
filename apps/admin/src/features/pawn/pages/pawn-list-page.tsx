import {
  Badge,
  DataTable,
  FilterBar,
  formatDateTime,
  type IDataTableColumn,
  ListPage,
  Money,
  Select,
  StatusBadge,
} from '@mu/ui';
import { useRef } from 'react';
import { Link, type ShouldRevalidateFunction, useLoaderData, useNavigation, useSearchParams } from 'react-router';
import { useSearchText } from '../../../hooks/use-search-text';
import { useTablePageSize } from '../../../hooks/use-table-page-size';
import { PHONE_ROWS } from '../../../lib/utils/list-size';
import { slicePage } from '../../../lib/utils/page-slice';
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

interface IPawnQuery {
  readonly status: PawnStatus | undefined;
  readonly attention: AttentionFilter;
  readonly q: string;
  readonly page: number;
}

export const loader = () => loadPawns();

/** Filtering and paging happen on the loaded list; only re-fetch when entering the page or explicitly revalidating. */
export const shouldRevalidate: ShouldRevalidateFunction = ({ currentUrl, nextUrl }) =>
  currentUrl.pathname !== nextUrl.pathname || currentUrl.href === nextUrl.href;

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
        <span className="line-clamp-1 font-medium">{asset.name}</span>
        <span className="line-clamp-1 text-xs text-muted dark:text-bodydark">
          {asset.modelCode}
          {contractReference ? ` · Hợp đồng ${contractReference}` : ''}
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
      <div className="flex flex-wrap items-center gap-1">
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
  const all = useLoaderData<typeof loader>();
  const [search, setSearch] = useSearchParams();
  const isLoading = useNavigation().state === 'loading';
  const pageContainer = useRef<HTMLElement>(null);

  const status = STATUSES.find((known) => known === search.get('status'));
  const attention = OVERDUE_FILTERS.find((known) => known === search.get('attention')) ?? 'all';
  const queryText = search.get('q')?.trim() ?? '';
  const page = Math.max(1, Math.trunc(Number(search.get('page'))) || 1);

  const show = (change: Partial<IPawnQuery>, replace = false): void => {
    const next = { status, attention, q: queryText, page: 1, ...change };
    setSearch(
      {
        ...(next.status && { status: next.status }),
        ...(next.attention !== 'all' && { attention: next.attention }),
        ...(next.q && { q: next.q }),
        ...(next.page > 1 && { page: String(next.page) }),
      },
      { replace: replace || 'q' in change },
    );
  };
  const [text, setText] = useSearchText(queryText, (q) => {
    show({ q });
  });

  const pageSize = useTablePageSize(pageContainer, {
    page,
    onPageSizeChange: (nextPage) => {
      show({ page: nextPage }, true);
    },
  });

  const needle = queryText.toLocaleLowerCase('vi');
  const found = all.filter((row) => {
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
  const { items, pagination } = slicePage(found, page, pageSize || PHONE_ROWS);

  return (
    <ListPage
      ref={pageContainer}
      isFitted
      title="Lưu giữ cầm cố"
      filters={
        <FilterBar
          className="border-0 bg-transparent p-0 shadow-none dark:bg-transparent"
          searchValue={text}
          onSearchChange={setText}
          searchPlaceholder="Tìm mã hợp đồng, tên mô hình, mã lưu giữ…"
          isSearchLoading={isLoading}
        >
          <Select
            aria-label="Cần chú ý"
            className="sm:w-44"
            value={attention}
            options={OVERDUE_FILTERS.map((value) => ({ value, label: ATTENTION_LABELS[value] }))}
            onValueChange={(value) => {
              show({ attention: OVERDUE_FILTERS.find((known) => known === value) ?? 'all' });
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
              show({ status: STATUSES.find((known) => known === value) });
            }}
          />
        </FilterBar>
      }
    >
      <DataTable
        columns={COLUMNS}
        data={items}
        rowKey={({ id }) => id}
        isRowLink
        isLoading={isLoading}
        emptyText="Chưa có hợp đồng cầm cố nào phù hợp. Yêu cầu cầm cố khách gửi sẽ hiện tại đây."
        pagination={pagination}
        onPageChange={(page) => {
          show({ page });
        }}
        storageKey="admin-pawn"
        labels={{ tableRegion: 'Danh sách hợp đồng cầm cố', recordCount: (count) => `${count} hợp đồng` }}
      />
    </ListPage>
  );
};
