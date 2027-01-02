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
  BUYBACK_STATUS_LABELS,
  BUYBACK_STATUS_LOOKS,
  type BuybackRow,
  type BuybackStatus,
  CONDITION_CASE_STATUS_LABELS,
  isConditionCasePending,
  loadBuybacks,
} from '../utils/buyback';

const ALL = 'all';
const STATUSES = Object.keys(BUYBACK_STATUS_LABELS) as BuybackStatus[];
const KINDS = ['all', 'buyback', 'trade'] as const;
type RequestKind = (typeof KINDS)[number];

const KIND_LABELS: Readonly<Record<RequestKind, string>> = {
  all: 'Thu mua & Đổi hàng',
  buyback: 'Thu mua',
  trade: 'Đổi hàng',
};

interface IBuybackQuery {
  readonly status: BuybackStatus | undefined;
  readonly kind: RequestKind;
  readonly q: string;
  readonly page: number;
}

export const loader = () => loadBuybacks();

/** Filtering and paging happen on the loaded list; only re-fetch when entering the page or explicitly revalidating. */
export const shouldRevalidate: ShouldRevalidateFunction = ({ currentUrl, nextUrl }) =>
  currentUrl.pathname !== nextUrl.pathname || currentUrl.href === nextUrl.href;

const COLUMNS: readonly IDataTableColumn<BuybackRow>[] = [
  {
    key: 'code',
    header: 'Hồ sơ',
    isEssential: true,
    className: 'whitespace-nowrap',
    render: ({ id, code, createdAt, tradeProductId }) => (
      <>
        <div className="flex items-center gap-2">
          <Link to={`/buyback/${id}`} className="font-medium hover:underline">
            {code}
          </Link>
          <Badge tone={tradeProductId !== null ? 'brand' : 'neutral'}>
            {tradeProductId !== null ? 'Đổi hàng' : 'Thu mua'}
          </Badge>
        </div>
        <span className="block text-xs text-muted dark:text-bodydark">{formatDateTime(createdAt)}</span>
      </>
    ),
  },
  {
    key: 'asset',
    header: 'Mô hình',
    isEssential: true,
    className: 'min-w-52',
    render: ({ asset, inboundReference }) => (
      <div>
        <span className="line-clamp-1 font-medium">{asset.name}</span>
        <span className="line-clamp-1 text-xs text-muted dark:text-bodydark">
          {asset.modelCode}
          {inboundReference ? ` · Vận đơn ${inboundReference}` : ''}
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
        <StatusBadge status={BUYBACK_STATUS_LOOKS[row.status]} label={BUYBACK_STATUS_LABELS[row.status]} />
        {isConditionCasePending(row) && row.conditionCaseStatus ? (
          <Badge tone="warning">{CONDITION_CASE_STATUS_LABELS[row.conditionCaseStatus]}</Badge>
        ) : null}
      </div>
    ),
  },
  {
    key: 'offer',
    header: 'Giá',
    className: 'text-right',
    render: ({ finalOffer, preliminaryOffer, estimate }) => {
      if (finalOffer) {
        return (
          <div className="text-right">
            <Money amountVnd={finalOffer.amountVnd} size="sm" />
            <span className="block text-xs text-muted dark:text-bodydark">Giá chốt</span>
          </div>
        );
      }
      if (preliminaryOffer) {
        return (
          <div className="text-right">
            <Money amountVnd={preliminaryOffer.amountVnd} size="sm" />
            <span className="block text-xs text-muted dark:text-bodydark">Giá sơ bộ</span>
          </div>
        );
      }
      if (estimate && estimate.estimateVnd !== null && estimate.manualReview === null) {
        return (
          <div className="text-right">
            <Money amountVnd={estimate.estimateVnd} size="sm" />
            <span className="block text-xs text-muted dark:text-bodydark">Dự kiến</span>
          </div>
        );
      }
      return <span className="text-xs text-muted dark:text-bodydark">Chờ định giá</span>;
    },
  },
];

export const Page = () => {
  const all = useLoaderData<typeof loader>();
  const [search, setSearch] = useSearchParams();
  const isLoading = useNavigation().state === 'loading';
  const pageContainer = useRef<HTMLElement>(null);

  const status = STATUSES.find((known) => known === search.get('status'));
  const kind = KINDS.find((known) => known === search.get('kind')) ?? 'all';
  const queryText = search.get('q')?.trim() ?? '';
  const page = Math.max(1, Math.trunc(Number(search.get('page'))) || 1);

  const show = (change: Partial<IBuybackQuery>, replace = false): void => {
    const next = { status, kind, q: queryText, page: 1, ...change };
    setSearch(
      {
        ...(next.status && { status: next.status }),
        ...(next.kind !== 'all' && { kind: next.kind }),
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
    if (kind === 'trade' && row.tradeProductId === null) return false;
    if (kind === 'buyback' && row.tradeProductId !== null) return false;
    if (!needle) return true;
    const haystack = [row.code, row.asset.name, row.asset.modelCode, row.inboundReference ?? '']
      .join(' ')
      .toLocaleLowerCase('vi');
    return haystack.includes(needle);
  });
  const { items, pagination } = slicePage(found, page, pageSize || PHONE_ROWS);

  return (
    <ListPage
      ref={pageContainer}
      isFitted
      title="Thu mua & đổi hàng"
      filters={
        <FilterBar
          className="border-0 bg-transparent p-0 shadow-none dark:bg-transparent"
          searchValue={text}
          onSearchChange={setText}
          searchPlaceholder="Tìm mã hồ sơ, tên mô hình, vận đơn…"
          isSearchLoading={isLoading}
        >
          <Select
            aria-label="Loại yêu cầu"
            className="sm:w-44"
            value={kind}
            options={KINDS.map((value) => ({ value, label: KIND_LABELS[value] }))}
            onValueChange={(value) => {
              show({ kind: KINDS.find((known) => known === value) ?? 'all' });
            }}
          />
          <Select
            aria-label="Trạng thái"
            className="sm:w-56"
            value={status ?? ALL}
            options={[
              { value: ALL, label: 'Tất cả trạng thái' },
              ...STATUSES.map((value) => ({ value, label: BUYBACK_STATUS_LABELS[value] })),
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
        emptyText="Chưa có yêu cầu thu mua hoặc đổi hàng nào phù hợp. Yêu cầu khách gửi sẽ hiện tại đây."
        pagination={pagination}
        onPageChange={(page) => {
          show({ page });
        }}
        storageKey="admin-buyback"
        labels={{ tableRegion: 'Danh sách yêu cầu thu mua', recordCount: (count) => `${count} yêu cầu` }}
      />
    </ListPage>
  );
};
