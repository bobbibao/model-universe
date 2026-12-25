import {
  Badge,
  Button,
  DataTable,
  EmptyState,
  FormPageSection,
  formatDateTime,
  type IDataTableColumn,
  ListPage,
  Pagination,
  Select,
  Tabs,
  useToast,
} from '@mu/ui';
import { type ReactNode, useState } from 'react';
import { Link, useLoaderData, useNavigation, useRevalidator, useSearchParams } from 'react-router';
import { Alert } from '../../../components/feedback/alert';
import { assertDone } from '../../../lib/api/api-answer';
import { shopApi } from '../../../lib/api/shop-api';
import { useWrite } from '../../../hooks/use-write';
import { paginationOf } from '../../../lib/utils/list-size';
import { orderPath } from '../../orders/utils/order';
import { productPath } from '../../products/utils/product';
import {
  ALERT_STATUSES,
  ALL,
  type Delivery,
  DELIVERY_STATUSES,
  loadAlerts,
  type Notice,
  PER_PAGE,
} from '../utils/alert';
import { MessageStates } from '../components/message-states';

export { loadAlerts as loader };

const TABS = [
  { value: 'alerts', label: 'Cần xem' },
  { value: 'deliveries', label: 'Tin đã gửi' },
  { value: 'notices', label: 'Agent và quảng cáo' },
];

const SEVERITIES: Readonly<
  Record<Notice['severity'], { readonly label: string; readonly tone: 'neutral' | 'warning' | 'danger' }>
> = {
  info: { label: 'Thông tin', tone: 'neutral' },
  warning: { label: 'Cần chú ý', tone: 'warning' },
  critical: { label: 'Nghiêm trọng', tone: 'danger' },
};

interface ICardProps {
  readonly title: ReactNode;
  readonly at: string;
  readonly text: string;
  readonly children: ReactNode;
}

const Card = ({ title, at, text, children }: ICardProps) => (
  <li>
    <FormPageSection title={title} description={formatDateTime(at)} className="p-4 sm:p-5">
      <div className="flex flex-col gap-3">
        <p className="text-sm break-words whitespace-pre-line">{text}</p>
        {children}
      </div>
    </FormPageSection>
  </li>
);

/** What staff have to look at, and whether the shop's messages went out. */
export const Page = () => {
  const data = useLoaderData<typeof loadAlerts>();
  const [search, setSearch] = useSearchParams();
  const isLoading = useNavigation().state === 'loading';
  const { revalidate } = useRevalidator();
  const { notify } = useToast();
  const { write, headersFor, problem } = useWrite();
  const [busyId, setBusyId] = useState<number>();

  const change = (next: Readonly<Record<string, string>>): void => {
    setSearch({ ...Object.fromEntries(search), ...next });
  };
  const act = async (id: number, done: string, call: () => Promise<void>): Promise<void> => {
    setBusyId(id);
    await write(async () => {
      await call();
      await revalidate();
      notify({ tone: 'success', title: done });
    });
    setBusyId(undefined);
  };
  const resolve = (alertId: number): Promise<void> =>
    act(alertId, 'Đã đánh dấu đã xử lý.', async () => {
      assertDone(
        await shopApi.PUT('/api/v1/admin/notifications/alerts/{alertId}/resolution', {
          params: { path: { alertId } },
          headers: headersFor(['resolve', alertId]),
        }),
      );
    });
  const retry = (deliveryId: number): void => {
    void act(deliveryId, 'Tin sẽ được gửi lại trong giây lát.', async () => {
      assertDone(
        await shopApi.PUT('/api/v1/admin/notifications/deliveries/{deliveryId}/retry', {
          params: { path: { deliveryId } },
          headers: headersFor(['retry', deliveryId]),
        }),
      );
    });
  };

  const columns: readonly IDataTableColumn<Delivery>[] = [
    {
      key: 'subject',
      header: 'Tin',
      isEssential: true,
      className: 'min-w-64',
      render: ({ subject, recipient }) => (
        <>
          <span className="line-clamp-1 font-medium">{subject}</span>
          <span className="block text-xs break-all text-muted dark:text-bodydark">{recipient}</span>
        </>
      ),
    },
    {
      key: 'createdAt',
      header: 'Tạo lúc',
      className: 'whitespace-nowrap',
      render: ({ createdAt }) => formatDateTime(createdAt),
    },
    {
      key: 'status',
      header: 'Trạng thái',
      className: 'min-w-56',
      render: (delivery) => <MessageStates messages={[delivery]} busyId={busyId} onRetry={retry} />,
    },
    { key: 'attemptCount', header: 'Số lần gửi' },
  ];

  const pagesOf = ({ page, total }: { readonly page: number; readonly total: number }) => ({
    page,
    total,
    totalPages: Math.max(1, Math.ceil(total / PER_PAGE)),
  });
  const turnPage = (page: number): void => {
    change({ page: String(page) });
  };
  const listOf = (shown: { readonly page: number; readonly total: number }, empty: string, cards: ReactNode) =>
    shown.total === 0 ? (
      <EmptyState title={empty} />
    ) : (
      <>
        <ul className="flex flex-col gap-3">{cards}</ul>
        <Pagination page={shown.page} totalPages={pagesOf(shown).totalPages} onPageChange={turnPage} />
      </>
    );

  const statuses = data.tab === 'alerts' ? ALERT_STATUSES : DELIVERY_STATUSES;
  const isDeliveries = data.tab === 'deliveries';
  return (
    <ListPage
      isFitted={isDeliveries}
      title="Cảnh báo vận hành"
      subtitle={isDeliveries ? undefined : 'Mỗi cảnh báo cũng được gửi vào nhóm Telegram theo chủ đề.'}
      contentClassName={isDeliveries ? undefined : 'flex flex-col gap-4'}
      banner={problem ? <Alert>{problem}</Alert> : undefined}
      tabs={
        <Tabs
          items={TABS}
          value={data.tab}
          listLabel="Các loại cảnh báo"
          onValueChange={(tab) => {
            setSearch({ tab });
          }}
        />
      }
      filters={
        data.tab === 'notices' ? undefined : (
          <Select
            aria-label="Trạng thái"
            className="sm:w-52"
            options={[{ value: ALL, label: 'Tất cả' }, ...statuses]}
            value={data.status ?? ALL}
            onValueChange={(status) => {
              change({ status, page: '1' });
            }}
          />
        )
      }
    >
      {data.tab === 'alerts'
        ? listOf(
            data.alerts,
            'Không có cảnh báo.',
            data.alerts.items.map(({ id, title, createdAt, content, orderId, productId, status, deliveries }) => (
              <Card key={id} title={title} at={createdAt} text={content}>
                <MessageStates messages={deliveries} busyId={busyId} onRetry={retry} />
                <div className="flex flex-wrap items-center gap-2.5">
                  {orderId === null ? null : (
                    <Button variant="secondary" size="sm" asChild>
                      <Link to={orderPath(orderId)}>Mở đơn #{orderId}</Link>
                    </Button>
                  )}
                  {productId === null ? null : (
                    <Button variant="secondary" size="sm" asChild>
                      <Link to={productPath(productId)}>Mở sản phẩm #{productId}</Link>
                    </Button>
                  )}
                  {status === 'open' ? (
                    <Button size="sm" disabled={busyId !== undefined} onClick={() => void resolve(id)}>
                      Đánh dấu đã xử lý
                    </Button>
                  ) : (
                    <Badge tone="success">Đã xử lý</Badge>
                  )}
                </div>
              </Card>
            )),
          )
        : null}
      {data.tab === 'notices'
        ? listOf(
            data.notices,
            'Chưa có thông báo nào.',
            data.notices.items.map(({ id, subject, message, severity, createdAt, deliveries }) => (
              <Card
                key={id}
                title={
                  <span className="flex flex-wrap items-center gap-2">
                    {subject}
                    <Badge tone={SEVERITIES[severity].tone}>{SEVERITIES[severity].label}</Badge>
                  </span>
                }
                at={createdAt}
                text={message}
              >
                {deliveries.length > 0 ? (
                  <MessageStates messages={deliveries} busyId={busyId} onRetry={retry} />
                ) : (
                  <p className="text-xs text-muted dark:text-bodydark">
                    Không gửi tin: thông báo lặp lại hoặc đã quá số tin trong ngày.
                  </p>
                )}
              </Card>
            )),
          )
        : null}
      {data.tab === 'deliveries' ? (
        <DataTable
          columns={columns}
          data={data.deliveries.items}
          rowKey={({ id }) => id}
          isLoading={isLoading}
          emptyText="Không có tin nào."
          pagination={paginationOf(data.deliveries)}
          onPageChange={turnPage}
          labels={{ tableRegion: 'Tin đã gửi', recordCount: (count) => `${count} tin` }}
        />
      ) : null}
    </ListPage>
  );
};
