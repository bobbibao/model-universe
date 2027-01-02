import {
  Button,
  DataTable,
  formatDateTime,
  Icon,
  IconButton,
  type IDataTableColumn,
  type IStatCardProps,
  ListPage,
  Money,
  StatCard,
  useToast,
} from '@mu/ui';
import { useRef, useState } from 'react';
import {
  createSearchParams,
  Link,
  type ShouldRevalidateFunction,
  useLoaderData,
  useRevalidator,
  useSearchParams,
} from 'react-router';
import { Alert } from '../../../components/feedback/alert';
import { LoadProblem } from '../../../components/feedback/load-problem';
import { focusWhenLost } from '../../../lib/focus/focus-management';
import { bodyOf } from '../../../lib/api/api-answer';
import { LeftOut, problemMessage } from '../../../lib/api/api-problem';
import { shopApi } from '../../../lib/api/shop-api';
import { useMeasuredList } from '../../../hooks/use-measured-list';
import { useWrite } from '../../../hooks/use-write';
import { paginationOf } from '../../../lib/utils/list-size';
import { CHANNEL_LABELS, isConfirmable, orderCode, orderPath, type OrderRow } from '../utils/order';
import { confirmOrders } from '../utils/order-writes';
import { OrderFilters } from '../components/order-filters';
import {
  type IOrderQuery,
  isSortKey,
  NO_FILTERS,
  orderSearch,
  readOrderQuery,
  requestOf,
  toSortState,
} from '../utils/order-query';
import { OrderStateBadge } from '../components/order-status';

export const loader = async () => ({
  stats: bodyOf(await shopApi.GET('/api/v1/admin/orders/stats')),
});

export const shouldRevalidate: ShouldRevalidateFunction = ({ currentUrl, nextUrl }) =>
  currentUrl.pathname !== nextUrl.pathname || currentUrl.href === nextUrl.href;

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
      <div className="relative flex flex-col justify-center max-sm:min-h-11">
        <Link to={orderPath(id)} className="font-medium after:absolute after:inset-0 hover:underline">
          {orderCode(id)}
        </Link>
        <span className="block text-xs text-muted dark:text-bodydark">{formatDateTime(createdAt)}</span>
      </div>
    ),
  },
  {
    key: 'customer',
    header: 'Khách hàng',
    isEssential: true,
    className: 'min-w-36 max-w-44 sm:max-w-56',
    render: ({ recipientName, phone, customer }) => (
      <>
        <span className="block truncate font-medium" title={recipientName}>
          {recipientName}
        </span>
        <span className="block truncate text-xs text-muted dark:text-bodydark">{phone || customer?.email}</span>
      </>
    ),
  },
  {
    key: 'totalVnd',
    header: 'Giá trị đơn',
    isSortable: true,
    className: 'text-right whitespace-nowrap',
    render: ({ totalVnd }) => <Money amountVnd={totalVnd} size="sm" className="font-semibold" />,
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
  const { stats } = useLoaderData<typeof loader>();
  const [search, setSearch] = useSearchParams();
  const { revalidate } = useRevalidator();
  const { notify } = useToast();
  const { write, isBusy, problem } = useWrite();
  const pageContainer = useRef<HTMLDivElement>(null);
  const [refusedOrders, setRefusedOrders] = useState<Awaited<ReturnType<typeof confirmOrders>>['refused']>([]);

  const query = readOrderQuery(search);
  const queryKey = JSON.stringify({
    q: query.q,
    status: query.status,
    channel: query.channel,
    attention: query.attention,
    sort: query.sort,
    direction: query.direction,
  });

  const show = (next: Partial<IOrderQuery>, replace = false): void => {
    setSearch(orderSearch({ ...query, page: 1, ...next }), { replace: replace || 'q' in next });
  };

  const {
    data: orders,
    isLoading,
    problem: loadProblem,
    reload,
  } = useMeasuredList({
    containerRef: pageContainer,
    page: query.page,
    queryKey,
    onPageChange: (page) => {
      show({ page }, true);
    },
    load: async (page, perPage) =>
      bodyOf(await shopApi.GET('/api/v1/admin/orders', { params: { query: requestOf({ ...query, page }, perPage) } })),
  });

  const items = orders?.items ?? [];
  const confirmable = items.filter(isConfirmable);

  const confirmAll = async (): Promise<void> => {
    await write(async () => {
      setRefusedOrders([]);
      const { confirmed, refused } = await confirmOrders(confirmable.map(({ id }) => id));
      setRefusedOrders(refused);
      await Promise.all([revalidate(), reload()]);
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
        className="block rounded-2xl"
      >
        <StatCard {...card} tone={isShown ? 'lead' : (card.tone ?? 'default')} className="h-full" />
      </Link>
    );
  };

  return (
    <ListPage
      ref={pageContainer}
      isFitted
      title="Đơn hàng"
      banner={
        problem || loadProblem || refusedOrders.length > 0 ? (
          <div className="space-y-2">
            {problem ? <Alert>{problem}</Alert> : null}
            {loadProblem ? (
              <LoadProblem isLoading={isLoading} onRetry={() => void reload()}>
                {loadProblem}
              </LoadProblem>
            ) : null}
            {refusedOrders.length > 0 ? (
              <Alert tone="warning">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 space-y-1">
                    <p className="font-medium">Chưa xác nhận được {refusedOrders.length} đơn:</p>
                    <ul className="max-h-40 space-y-0.5 overflow-y-auto">
                      {refusedOrders.map(({ id, reason }) => (
                        <li key={id} className="wrap-anywhere">
                          <span className="font-medium">{orderCode(id)}</span>: {problemMessage(new LeftOut(reason))}
                        </li>
                      ))}
                    </ul>
                  </div>
                  <IconButton
                    aria-label="Đóng cảnh báo"
                    variant="ghost"
                    size="md"
                    className="-my-1.5 -mr-2 shrink-0"
                    onClick={() => {
                      setRefusedOrders([]);
                      focusWhenLost(pageContainer);
                    }}
                  >
                    <Icon name="close" size={16} />
                  </IconButton>
                </div>
              </Alert>
            ) : null}
          </div>
        ) : undefined
      }
      actions={
        <Button asChild>
          <Link to="/orders/new">+ Tạo đơn</Link>
        </Button>
      }
      stats={
        <div className="grid grid-cols-2 gap-2 lg:grid-cols-5">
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
      <DataTable
        columns={COLUMNS}
        data={items}
        rowKey={({ id }) => id}
        isRowLink
        isLoading={isLoading}
        emptyText="Không có đơn hàng phù hợp. Đơn khách đặt trên cửa hàng và đơn bán trực tiếp sẽ hiện tại đây."
        sort={toSortState(query)}
        onSortChange={({ key, direction }) => {
          if (isSortKey(key)) show({ sort: key, direction });
        }}
        pagination={orders ? paginationOf(orders) : undefined}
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
