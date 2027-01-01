import { DataTable, FilterBar, formatDateTime, type IDataTableColumn, ListPage, Select, StatusBadge } from '@mu/ui';
import { useRef } from 'react';
import { Link, useSearchParams } from 'react-router';
import { LoadProblem } from '../../../components/feedback/load-problem';
import { useMeasuredList } from '../../../hooks/use-measured-list';
import { bodyOf } from '../../../lib/api/api-answer';
import { shopApi } from '../../../lib/api/shop-api';
import { paginationOf } from '../../../lib/utils/list-size';
import { orderCode, orderPath } from '../../orders/utils/order';
import {
  REASON_LABELS,
  RESOLUTION_LABELS,
  type ReturnRow,
  type ReturnStatus,
  STATUS_LABELS,
  STATUS_LOOKS,
} from '../utils/return';

const ALL = 'all';
const STATUSES = Object.keys(STATUS_LABELS) as ReturnStatus[];
/** The list opens on what somebody has to look at. */
const WAITING: ReturnStatus = 'REQUESTED';

const COLUMNS: readonly IDataTableColumn<ReturnRow>[] = [
  {
    key: 'id',
    header: 'Yêu cầu',
    isEssential: true,
    className: 'whitespace-nowrap',
    render: ({ id, createdAt }) => (
      <div className="relative flex flex-col justify-center max-sm:min-h-11">
        <Link to={`/returns/${id}`} className="font-medium after:absolute after:inset-0 hover:underline">
          #{id}
        </Link>
        <span className="block text-xs text-muted dark:text-bodydark">{formatDateTime(createdAt)}</span>
      </div>
    ),
  },
  {
    key: 'orderId',
    header: 'Đơn hàng',
    className: 'whitespace-nowrap',
    render: ({ orderId }) => (
      <Link to={orderPath(orderId)} className="inline-flex items-center hover:underline max-sm:min-h-11">
        {orderCode(orderId)}
      </Link>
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
    key: 'lines',
    header: 'Mô hình cần hỗ trợ',
    isEssential: true,
    className: 'min-w-40 max-w-52 sm:min-w-56 sm:max-w-72',
    render: ({ lines: [first, ...others] }) =>
      first ? (
        <>
          <span className="line-clamp-1" title={`${first.productName} × ${first.quantity}`}>
            {first.productName} × {first.quantity}
          </span>
          <span className="line-clamp-1 text-xs text-muted dark:text-bodydark">
            {REASON_LABELS[first.reason]}
            {others.length > 0 ? ` · và ${others.length} mô hình khác` : null}
          </span>
        </>
      ) : (
        '—'
      ),
  },
  {
    key: 'status',
    header: 'Trạng thái',
    isEssential: true,
    render: ({ status }) => <StatusBadge status={STATUS_LOOKS[status]} label={STATUS_LABELS[status]} />,
  },
  {
    key: 'resolution',
    header: 'Phương án',
    className: 'whitespace-nowrap',
    render: ({ resolutionStatus }) => (resolutionStatus ? RESOLUTION_LABELS[resolutionStatus] : '—'),
  },
];

export const Page = () => {
  const [search, setSearch] = useSearchParams();
  const pageContainer = useRef<HTMLElement>(null);

  const asked = search.get('status') ?? WAITING;
  const status = STATUSES.find((known) => known === asked);
  const page = Math.max(1, Math.trunc(Number(search.get('page'))) || 1);

  const show = (next: { readonly status: ReturnStatus | undefined; readonly page?: number }, replace = false): void => {
    setSearch(
      {
        ...(next.status !== WAITING && { status: next.status ?? ALL }),
        ...(next.page !== undefined && next.page > 1 && { page: String(next.page) }),
      },
      { replace },
    );
  };

  const {
    data: returns,
    isLoading,
    problem,
    reload,
  } = useMeasuredList({
    containerRef: pageContainer,
    page,
    queryKey: status ?? ALL,
    onPageChange: (nextPage) => {
      show({ status, page: nextPage }, true);
    },
    load: async (requestedPage, perPage) => {
      const query = { page: requestedPage, perPage, ...(status && { status }) };
      return bodyOf(await shopApi.GET('/api/v1/admin/returns', { params: { query } }));
    },
  });

  return (
    <ListPage
      ref={pageContainer}
      isFitted
      title="Trả hàng và hỗ trợ mô hình"
      banner={
        problem ? (
          <LoadProblem isLoading={isLoading} onRetry={() => void reload()}>
            {problem}
          </LoadProblem>
        ) : undefined
      }
      filters={
        <FilterBar className="border-0 bg-transparent p-0 shadow-none dark:bg-transparent">
          <Select
            aria-label="Trạng thái"
            className="sm:w-52"
            value={status ?? ALL}
            options={[
              { value: ALL, label: 'Tất cả trạng thái' },
              ...STATUSES.map((value) => ({ value, label: STATUS_LABELS[value] })),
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
        data={returns?.items ?? []}
        rowKey={({ id }) => id}
        isLoading={isLoading}
        emptyText="Chưa có yêu cầu hỗ trợ nào. Yêu cầu trả hàng, đổi mô hình hoặc bổ sung phụ kiện của khách sẽ hiện tại đây."
        pagination={returns ? paginationOf(returns) : undefined}
        onPageChange={(next) => {
          show({ status, page: next });
        }}
        storageKey="admin-returns"
        labels={{ tableRegion: 'Danh sách yêu cầu hỗ trợ', recordCount: (count) => `${count} yêu cầu` }}
      />
    </ListPage>
  );
};
