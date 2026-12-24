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
import { Link, useLoaderData, useNavigation, useSearchParams } from 'react-router';
import { bodyOf } from '../../lib/api-answer';
import { shopApi } from '../../lib/shop-api';
import { HOLD_STATUSES, holdPath, type HoldRow, type HoldStatus } from './hold';

const ALL = 'all';
const STATUSES = Object.keys(HOLD_STATUSES) as HoldStatus[];

export const loader = async () => bodyOf(await shopApi.GET('/api/v1/admin/reservations'));

const COLUMNS: readonly IDataTableColumn<HoldRow>[] = [
  {
    key: 'id',
    header: 'Giữ hàng',
    isEssential: true,
    className: 'whitespace-nowrap',
    render: ({ id, createdAt }) => (
      <>
        <Link to={holdPath(id)} className="font-medium hover:underline">
          H{id}
        </Link>
        <span className="block text-xs text-muted dark:text-bodydark">{formatDateTime(createdAt)}</span>
      </>
    ),
  },
  {
    key: 'product',
    header: 'Mô hình',
    isEssential: true,
    className: 'min-w-56',
    render: ({ productName, quantity }) => `${productName} × ${quantity}`,
  },
  { key: 'customer', header: 'Khách hàng', render: ({ customer }) => customer?.name ?? '—' },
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
      <>
        <StatusBadge status={HOLD_STATUSES[status].look} label={HOLD_STATUSES[status].label} />
        {isDisputed || needsReconciliation ? (
          <span className="mt-1 block text-xs text-danger">{isDisputed ? 'Đang tranh chấp' : 'Cần đối soát'}</span>
        ) : null}
      </>
    ),
  },
];

export const Page = () => {
  const holds = useLoaderData<typeof loader>();
  const [search, setSearch] = useSearchParams();
  const isLoading = useNavigation().state === 'loading';
  const status = STATUSES.find((known) => known === search.get('status'));
  const shown = status ? holds.filter((hold) => hold.status === status) : holds;

  return (
    <ListPage
      title="Giữ hàng"
      subtitle={`${shown.length} lượt giữ hàng`}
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
              setSearch(value === ALL ? {} : { status: value });
            }}
          />
        </FilterBar>
      }
    >
      <DataTable
        columns={COLUMNS}
        data={shown}
        rowKey={({ id }) => id}
        isLoading={isLoading}
        emptyText="Chưa có lượt giữ hàng nào."
        storageKey="admin-holds"
        labels={{ tableRegion: 'Danh sách giữ hàng', recordCount: (count) => `${count} lượt giữ hàng` }}
      />
    </ListPage>
  );
};
