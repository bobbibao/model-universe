import {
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
import { useTablePageSize } from '../../../hooks/use-table-page-size';
import { bodyOf } from '../../../lib/api/api-answer';
import { slicePage } from '../../../lib/utils/page-slice';
import { shopApi } from '../../../lib/api/shop-api';
import { PHONE_ROWS } from '../../../lib/utils/list-size';
import { HOLD_STATUSES, holdPath, type HoldRow, type HoldStatus } from '../utils/hold';

const ALL = 'all';
const STATUSES = Object.keys(HOLD_STATUSES) as HoldStatus[];

export const loader = async () => bodyOf(await shopApi.GET('/api/v1/admin/reservations'));

/** Filtering and paging happen on the loaded list; only re-fetch when entering the page or explicitly revalidating. */
export const shouldRevalidate: ShouldRevalidateFunction = ({ currentUrl, nextUrl }) =>
  currentUrl.pathname !== nextUrl.pathname || currentUrl.href === nextUrl.href;

const COLUMNS: readonly IDataTableColumn<HoldRow>[] = [
  {
    key: 'id',
    header: 'Giữ hàng',
    isEssential: true,
    className: 'whitespace-nowrap',
    render: ({ id, createdAt }) => (
      <div className="relative flex flex-col justify-center max-sm:min-h-11">
        <Link to={holdPath(id)} className="font-medium after:absolute after:inset-0 hover:underline">
          H{id}
        </Link>
        <span className="block text-xs text-muted dark:text-bodydark">{formatDateTime(createdAt)}</span>
      </div>
    ),
  },
  {
    key: 'product',
    header: 'Mô hình',
    isEssential: true,
    className: 'min-w-40 max-w-52 sm:min-w-56 sm:max-w-72',
    render: ({ productName, quantity }) => (
      <span className="line-clamp-2" title={`${productName} × ${quantity}`}>
        {productName} × {quantity}
      </span>
    ),
  },
  {
    key: 'customer',
    header: 'Khách hàng',
    className: 'max-w-36 sm:max-w-48',
    render: ({ customer }) => (
      <span className="block truncate" title={customer?.name}>
        {customer?.name ?? '—'}
      </span>
    ),
  },
  {
    key: 'paid',
    header: 'Đã trả',
    className: 'whitespace-nowrap',
    render: ({ paidVnd, totalVnd }) => (
      <>
        <Money amountVnd={paidVnd} size="sm" />
        <span className="block text-xs text-muted dark:text-bodydark">
          trên <Money amountVnd={totalVnd} size="sm" />
        </span>
      </>
    ),
  },
  {
    key: 'expiresAt',
    header: 'Giữ đến',
    className: 'whitespace-nowrap',
    render: ({ expiresAt }) => (expiresAt ? formatDateTime(expiresAt) : '—'),
  },
  {
    key: 'status',
    header: 'Trạng thái',
    isEssential: true,
    render: ({ status, isDisputed, needsReconciliation }) => (
      <span className="flex flex-col items-start gap-0.5">
        <StatusBadge status={HOLD_STATUSES[status].look} label={HOLD_STATUSES[status].label} />
        {isDisputed || needsReconciliation ? (
          <span className="text-xs text-danger">{isDisputed ? 'Đang tranh chấp' : 'Cần đối soát'}</span>
        ) : null}
      </span>
    ),
  },
];

export const Page = () => {
  const holds = useLoaderData<typeof loader>();
  const [search, setSearch] = useSearchParams();
  const isLoading = useNavigation().state === 'loading';
  const pageContainer = useRef<HTMLElement>(null);
  const status = STATUSES.find((known) => known === search.get('status'));
  const page = Math.max(1, Math.trunc(Number(search.get('page'))) || 1);
  const shown = status ? holds.filter((hold) => hold.status === status) : holds;

  const show = (next: { readonly status?: HoldStatus | undefined; readonly page?: number }, replace = false): void => {
    const nextStatus = 'status' in next ? next.status : status;
    const nextPage = next.page ?? 1;
    setSearch(
      { ...(nextStatus && { status: nextStatus }), ...(nextPage > 1 && { page: String(nextPage) }) },
      { preventScrollReset: true, replace },
    );
  };

  const pageSize = useTablePageSize(pageContainer, {
    page,
    onPageSizeChange: (nextPage) => {
      show({ page: nextPage }, true);
    },
  });
  const { items, pagination } = slicePage(shown, page, pageSize || PHONE_ROWS);

  return (
    <ListPage
      ref={pageContainer}
      isFitted
      title="Giữ hàng"
      filters={
        <FilterBar className="border-0 bg-transparent p-0 shadow-none dark:bg-transparent">
          <Select
            aria-label="Trạng thái"
            className="sm:w-56"
            value={status ?? ALL}
            options={[
              { value: ALL, label: 'Tất cả trạng thái' },
              ...STATUSES.map((value) => ({ value, label: HOLD_STATUSES[value].label })),
            ]}
            onValueChange={(value) => {
              show({ status: STATUSES.find((known) => known === value), page: 1 });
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
        emptyText="Chưa có lượt giữ hàng nào. Yêu cầu đặt cọc giữ mô hình của khách sẽ hiện tại đây."
        pagination={pagination}
        onPageChange={(page) => {
          show({ page });
        }}
        storageKey="admin-holds"
        labels={{ tableRegion: 'Danh sách giữ hàng', recordCount: (count) => `${count} lượt giữ hàng` }}
      />
    </ListPage>
  );
};
