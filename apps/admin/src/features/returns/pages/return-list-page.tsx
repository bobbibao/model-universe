import { DataTable, FilterBar, formatDateTime, type IDataTableColumn, ListPage, Select, StatusBadge } from '@mu/ui';
import { Link, type LoaderFunctionArgs, useLoaderData, useNavigation, useSearchParams } from 'react-router';
import { bodyOf } from '../../../lib/api/api-answer';
import { shopApi } from '../../../lib/api/shop-api';
import { paginationOf, rowsInWindow } from '../../../lib/utils/list-size';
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

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const search = new URL(request.url).searchParams;
  const asked = search.get('status') ?? WAITING;
  const status = STATUSES.find((known) => known === asked);
  const page = Math.max(1, Math.trunc(Number(search.get('page'))) || 1);
  const query = { page, perPage: rowsInWindow(), ...(status && { status }) };
  return { status, returns: bodyOf(await shopApi.GET('/api/v1/admin/returns', { params: { query } })) };
};

const COLUMNS: readonly IDataTableColumn<ReturnRow>[] = [
  {
    key: 'id',
    header: 'Yêu cầu',
    isEssential: true,
    className: 'whitespace-nowrap',
    render: ({ id, createdAt }) => (
      <>
        <Link to={`/returns/${id}`} className="font-medium hover:underline">
          #{id}
        </Link>
        <span className="block text-xs text-muted dark:text-bodydark">{formatDateTime(createdAt)}</span>
      </>
    ),
  },
  {
    key: 'orderId',
    header: 'Đơn hàng',
    render: ({ orderId }) => (
      <Link to={orderPath(orderId)} className="hover:underline">
        {orderCode(orderId)}
      </Link>
    ),
  },
  {
    key: 'customer',
    header: 'Khách hàng',
    className: 'whitespace-nowrap',
    render: ({ customer }) => customer?.name ?? '—',
  },
  {
    key: 'lines',
    header: 'Mô hình cần hỗ trợ',
    isEssential: true,
    className: 'min-w-56',
    render: ({ lines: [first, ...others] }) =>
      first ? (
        <>
          <span className="line-clamp-1">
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
  const { status, returns } = useLoaderData<typeof loader>();
  const [, setSearch] = useSearchParams();
  const isLoading = useNavigation().state === 'loading';

  const show = (next: { readonly status: ReturnStatus | undefined; readonly page?: number }): void => {
    setSearch({
      ...(next.status !== WAITING && { status: next.status ?? ALL }),
      ...(next.page !== undefined && next.page > 1 && { page: String(next.page) }),
    });
  };

  return (
    <ListPage
      isFitted
      title="Trả hàng và hỗ trợ mô hình"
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
        data={returns.items}
        rowKey={({ id }) => id}
        isLoading={isLoading}
        emptyText="Chưa có yêu cầu hỗ trợ."
        pagination={paginationOf(returns)}
        onPageChange={(next) => {
          show({ status, page: next });
        }}
        storageKey="admin-returns"
        labels={{ tableRegion: 'Danh sách yêu cầu hỗ trợ', recordCount: (count) => `${count} yêu cầu` }}
      />
    </ListPage>
  );
};
