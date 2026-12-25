import {
  Button,
  DataTable,
  formatDateTime,
  type IDataTableColumn,
  type IStatCardProps,
  ListPage,
  Money,
  StatCard,
  useToast,
} from '@mu/ui';
import { useRef } from 'react';
import {
  createSearchParams,
  Link,
  type LoaderFunctionArgs,
  useLoaderData,
  useNavigation,
  useRevalidator,
  useSearchParams,
} from 'react-router';
import { Alert } from '../../../components/feedback/alert';
import { focusWhenLost } from '../../../lib/focus/focus-management';
import { bodyOf } from '../../../lib/api/api-answer';
import { shopApi } from '../../../lib/api/shop-api';
import { useWrite } from '../../../hooks/use-write';
import { CHANNEL_LABELS, isConfirmable, orderCode, orderPath, type OrderRow } from '../utils/order';
import { confirmOrders } from '../utils/order-writes';
import { OrderFilters } from '../components/order-filters';
import {
  type IOrderQuery,
  isSortKey,
  NO_FILTERS,
  orderSearch,
  PER_PAGE,
  readOrderQuery,
  requestOf,
  toSortState,
} from '../utils/order-query';
import { OrderStateBadge } from '../components/order-status';

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const query = readOrderQuery(new URL(request.url).searchParams);
  const [orders, stats] = await Promise.all([
    shopApi.GET('/api/v1/admin/orders', { params: { query: requestOf(query) } }),
    shopApi.GET('/api/v1/admin/orders/stats'),
  ]);
  return { query, orders: bodyOf(orders), stats: bodyOf(stats) };
};

const PaymentText = ({ order }: { readonly order: OrderRow }) => {
  if (order.status === 'CANCELLED') return <span className="text-muted dark:text-bodydark">Đơn đã hủy</span>;
  if (order.outstandingVnd === 0) return <span>Đã thanh toán</span>;
  return (
    <span className="font-medium text-danger">
      Còn thu <Money amountVnd={order.outstandingVnd} size="sm" tone="danger" />
    </span>
  );
};

const COLUMNS: readonly IDataTableColumn<OrderRow>[] = [
  {
    key: 'createdAt',
    header: 'Đơn hàng',
    isSortable: true,
    isEssential: true,
    className: 'whitespace-nowrap',
    render: ({ id, createdAt }) => (
      <>
        <Link to={orderPath(id)} className="font-medium hover:underline">
          {orderCode(id)}
        </Link>
        <span className="block text-xs text-muted dark:text-bodydark">{formatDateTime(createdAt)}</span>
      </>
    ),
  },
  {
    key: 'customer',
    header: 'Khách hàng',
    isEssential: true,
    className: 'min-w-36',
    render: ({ recipientName, phone, customer }) => (
      <>
        <span className="font-medium">{recipientName}</span>
        <span className="block text-xs text-muted dark:text-bodydark">{phone || customer?.email}</span>
      </>
    ),
  },
  {
    key: 'totalVnd',
    header: 'Giá trị đơn',
    isSortable: true,
    className: 'whitespace-nowrap',
    render: ({ totalVnd }) => <Money amountVnd={totalVnd} size="sm" />,
  },
  {
    key: 'payment',
    header: 'Thanh toán',
    className: 'whitespace-nowrap',
    render: (order) => <PaymentText order={order} />,
  },
  {
    key: 'status',
    header: 'Trạng thái',
    isSortable: true,
    isEssential: true,
    render: (order) => <OrderStateBadge order={order} />,
  },
  { key: 'salesChannel', header: 'Kênh bán', render: ({ salesChannel }) => CHANNEL_LABELS[salesChannel] },
  {
    key: 'updatedAt',
    header: 'Cập nhật',
    isSortable: true,
    className: 'whitespace-nowrap',
    render: ({ updatedAt }) => formatDateTime(updatedAt),
  },
];

type Shortcut = Pick<IOrderQuery, 'status' | 'attention'>;
const SHORTCUTS = {
  toConfirm: { status: [], attention: 'to_confirm' },
  processing: { status: ['PROCESSING'], attention: undefined },
  shipping: { status: ['SHIPPED'], attention: undefined },
  unpaid: { status: [], attention: 'unpaid' },
  cancellation: { status: [], attention: 'cancellation' },
} as const satisfies Readonly<Record<string, Shortcut>>;

export const Page = () => {
  const { query, orders, stats } = useLoaderData<typeof loader>();
  const { items, page, total } = orders;
  const [, setSearch] = useSearchParams();
  const { revalidate } = useRevalidator();
  const { notify } = useToast();
  const { write, isBusy, problem } = useWrite();
  const pageContainer = useRef<HTMLDivElement>(null);
  const isLoading = useNavigation().state === 'loading';
  const confirmable = items.filter(isConfirmable);

  const show = (next: Partial<IOrderQuery>): void => {
    setSearch(orderSearch({ ...query, page: 1, ...next }), { replace: 'q' in next });
  };

  const confirmAll = async (): Promise<void> => {
    await write(async () => {
      const { confirmed, refused } = await confirmOrders(confirmable.map(({ id }) => id));
      await revalidate();
      focusWhenLost(pageContainer);
      notify({
        tone: refused.length > 0 ? 'warning' : 'success',
        title:
          refused.length > 0
            ? `Đã xác nhận ${confirmed.length} đơn. Chưa xác nhận được: ${refused.map(({ id }) => orderCode(id)).join(', ')}.`
            : `Đã xác nhận ${confirmed.length} đơn.`,
      });
    });
  };

  const cardOf = (shortcut: Shortcut, card: IStatCardProps & { readonly label: string }) => {
    const isShown = query.status.join() === shortcut.status.join() && query.attention === shortcut.attention;
    return (
      <Link
        key={card.label}
        to={{ search: createSearchParams(orderSearch({ ...query, ...NO_FILTERS, ...shortcut, page: 1 })).toString() }}
        aria-current={isShown ? 'true' : undefined}
        className="block rounded-card"
      >
        <StatCard {...card} tone={isShown ? 'lead' : (card.tone ?? 'default')} className="h-full" />
      </Link>
    );
  };

  return (
    <ListPage
      ref={pageContainer}
      title="Đơn hàng"
      subtitle={`${total} đơn hàng`}
      actions={
        <Button asChild>
          <Link to="/orders/new">Tạo đơn bán trực tiếp</Link>
        </Button>
      }
      stats={
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {cardOf(SHORTCUTS.toConfirm, {
            label: 'Chờ xác nhận',
            value: stats.toConfirm,
            iconName: 'shield',
            tone: stats.toConfirm > 0 ? 'warning' : 'default',
          })}
          {cardOf(SHORTCUTS.processing, { label: 'Chờ xử lý', value: stats.processing, iconName: 'orders' })}
          {cardOf(SHORTCUTS.shipping, { label: 'Đang giao', value: stats.shipping, iconName: 'truck' })}
          {cardOf(SHORTCUTS.unpaid, {
            label: 'Còn phải thu',
            amountVnd: stats.receivableVnd,
            detail: `${stats.unpaidOrders} đơn chưa thu đủ`,
            iconName: 'receipt',
          })}
          {cardOf(SHORTCUTS.cancellation, {
            label: 'Yêu cầu hủy',
            value: stats.cancellationRequests,
            iconName: 'alert',
            tone: stats.cancellationRequests > 0 ? 'warning' : 'default',
          })}
        </div>
      }
      filters={<OrderFilters query={query} isLoading={isLoading} onChange={show} />}
    >
      {problem ? <Alert>{problem}</Alert> : null}
      <DataTable
        columns={COLUMNS}
        data={items}
        rowKey={({ id }) => id}
        isLoading={isLoading}
        emptyText="Không có đơn hàng phù hợp."
        sort={toSortState(query)}
        onSortChange={({ key, direction }) => {
          if (isSortKey(key)) show({ sort: key, direction });
        }}
        pagination={{ page, total, totalPages: Math.max(1, Math.ceil(total / PER_PAGE)) }}
        onPageChange={(next) => {
          show({ page: next });
        }}
        storageKey="admin-orders"
        labels={{ tableRegion: 'Danh sách đơn hàng', recordCount: (count) => `${count} đơn hàng` }}
        actions={
          query.attention === 'to_confirm' && confirmable.length > 0 ? (
            <Button size="sm" isLoading={isBusy} onClick={() => void confirmAll()}>
              Xác nhận {confirmable.length} đơn trên trang
            </Button>
          ) : undefined
        }
      />
    </ListPage>
  );
};
