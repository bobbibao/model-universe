import {
  Badge,
  DataTable,
  EmptyState,
  formatDateTime,
  type IconName,
  type IDataTableColumn,
  ListPage,
  Pagination,
  Select,
  Tabs,
  useToast,
} from '@mu/ui';
import { type ReactNode, type RefObject, useRef, useState } from 'react';
import { useLoaderData, useNavigation, useRevalidator, useSearchParams } from 'react-router';
import { Alert } from '../../../components/feedback/alert';
import { LoadProblem } from '../../../components/feedback/load-problem';
import { useMeasuredList } from '../../../hooks/use-measured-list';
import { assertDone } from '../../../lib/api/api-answer';
import { shopApi } from '../../../lib/api/shop-api';
import { useWrite } from '../../../hooks/use-write';
import { paginationOf } from '../../../lib/utils/list-size';
import {
  ALERT_STATUSES,
  ALL,
  type Delivery,
  DELIVERY_STATUSES,
  fetchDeliveries,
  loadAlerts,
  type Notice,
  PER_PAGE,
  topicIn,
} from '../utils/alert';
import { problemText, recipientText } from '../utils/message';
import { settleAlert } from '../utils/open-alerts';
import { AlertRow } from '../components/alert-row';
import { NoticeList, NoticeRow } from '../components/notice-list';
import { useLookedAt } from '../hooks/use-looked-at';
import { MessageStates, SentState } from '../components/message-states';
import { TopicFilter } from '../components/topic-filter';

export { loadAlerts as loader };

const TABS = [
  { value: 'alerts', label: 'Cần xem' },
  { value: 'deliveries', label: 'Tin đã gửi' },
  { value: 'notices', label: 'AI và quảng cáo' },
];

const SEVERITIES: Readonly<
  Record<
    Notice['severity'],
    {
      readonly label: string;
      readonly tone: 'neutral' | 'warning' | 'danger';
      readonly look: { readonly iconName: IconName; readonly iconClassName: string };
    }
  >
> = {
  info: {
    ...{ label: 'Thông tin', tone: 'neutral' },
    look: { iconName: 'info', iconClassName: 'bg-mist-deep text-mist-ink' },
  },
  warning: {
    ...{ label: 'Cần chú ý', tone: 'warning' },
    look: {
      iconName: 'alert',
      iconClassName: 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200',
    },
  },
  critical: {
    ...{ label: 'Nghiêm trọng', tone: 'danger' },
    look: { iconName: 'alert', iconClassName: 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-200' },
  },
};

interface IDeliveryTableProps {
  readonly containerRef: RefObject<HTMLElement | null>;
  readonly page: number;
  readonly status: Delivery['status'] | undefined;
  readonly busyDeliveryId: number | undefined;
  readonly isBusy: boolean;
  readonly reloadKey: number;
  readonly onRetry: (id: number) => void;
  readonly onPageChange: (page: number, replace?: boolean) => void;
}

const DeliveryTable = ({
  containerRef,
  page,
  status,
  busyDeliveryId,
  isBusy,
  reloadKey,
  onRetry,
  onPageChange,
}: IDeliveryTableProps) => {
  const {
    data: deliveries,
    isLoading,
    problem,
    reload,
  } = useMeasuredList({
    containerRef,
    page,
    queryKey: `${status ?? ALL}:${reloadKey}`,
    layoutKey: 'deliveries',
    onPageChange: (nextPage) => {
      onPageChange(nextPage, true);
    },
    load: (requestedPage, perPage) => fetchDeliveries(requestedPage, perPage, status),
  });

  const columns: readonly IDataTableColumn<Delivery>[] = [
    {
      key: 'subject',
      header: 'Tin',
      isEssential: true,
      className: 'min-w-64',
      render: ({ subject }) => <span className="line-clamp-1 font-medium">{subject}</span>,
    },
    {
      key: 'recipient',
      header: 'Gửi tới',
      isEssential: true,
      className: 'min-w-56',
      render: (delivery) => <span className="wrap-anywhere">{recipientText(delivery)}</span>,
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
      render: (delivery) => (
        <>
          <SentState message={delivery} busyId={busyDeliveryId} isDisabled={isBusy} onRetry={onRetry} />
          {delivery.lastError && delivery.status !== 'sent' ? (
            <span className="mt-1 block text-xs wrap-anywhere text-mist-muted">{problemText(delivery.lastError)}</span>
          ) : null}
        </>
      ),
    },
    { key: 'attemptCount', header: 'Số lần gửi' },
  ];

  return (
    <>
      {problem ? (
        <LoadProblem isLoading={isLoading} onRetry={() => void reload()}>
          {problem}
        </LoadProblem>
      ) : null}
      <DataTable
        columns={columns}
        data={deliveries?.items ?? []}
        rowKey={({ id }) => id}
        isLoading={isLoading}
        emptyText={
          status
            ? `Không có tin nào ở trạng thái “${DELIVERY_STATUSES.find(({ value }) => value === status)?.label}”.`
            : 'Chưa có tin nào được gửi. Tin gửi qua email, Telegram hoặc trình duyệt sẽ hiện tại đây.'
        }
        pagination={deliveries ? paginationOf(deliveries) : undefined}
        onPageChange={(nextPage) => {
          onPageChange(nextPage);
        }}
        labels={{ tableRegion: 'Tin đã gửi', recordCount: (count) => `${count} tin` }}
      />
    </>
  );
};

/** What staff have to look at, and whether the shop's messages went out. */
export const Page = () => {
  const data = useLoaderData<typeof loadAlerts>();
  const [search, setSearch] = useSearchParams();
  const { location: next } = useNavigation();
  const { revalidate } = useRevalidator();
  const { notify } = useToast();
  const { write, headersFor, isBusy, problem } = useWrite();
  const pageContainer = useRef<HTMLElement>(null);
  const [busyAction, setBusyAction] = useState<{ readonly kind: 'alert' | 'delivery'; readonly id: number }>();
  const [reloadKey, setReloadKey] = useState(0);
  const busyDeliveryId = busyAction?.kind === 'delivery' ? busyAction.id : undefined;

  const page = Math.max(1, Math.trunc(Number(search.get('page'))) || 1);

  useLookedAt(data.tab === 'alerts' ? data.alerts.items : undefined);

  const change = (next: Readonly<Record<string, string>>, replace = false): void => {
    setSearch({ ...Object.fromEntries(search), ...next }, { replace });
  };
  const act = async (
    kind: 'alert' | 'delivery',
    id: number,
    done: string,
    call: () => Promise<void>,
  ): Promise<void> => {
    await write(async () => {
      setBusyAction({ kind, id });
      try {
        await call();
        await revalidate();
        setReloadKey((count) => count + 1);
        notify({ tone: 'success', title: done });
      } finally {
        setBusyAction(undefined);
      }
    });
  };
  const resolve = (alertId: number): Promise<void> =>
    act('alert', alertId, 'Đã đánh dấu đã xử lý.', () => settleAlert(alertId, headersFor(['resolve', alertId])));
  const retry = (deliveryId: number): void => {
    void act('delivery', deliveryId, 'Tin sẽ được gửi lại trong giây lát.', async () => {
      assertDone(
        await shopApi.PUT('/api/v1/admin/notifications/deliveries/{deliveryId}/retry', {
          params: { path: { deliveryId } },
          headers: headersFor(['retry', deliveryId]),
        }),
      );
    });
  };

  const pagesOf = ({ page: currentPage, total }: { readonly page: number; readonly total: number }) => ({
    page: currentPage,
    total,
    totalPages: Math.max(1, Math.ceil(total / PER_PAGE)),
  });
  const turnPage = (nextPage: number, replace = false): void => {
    change({ page: String(nextPage) }, replace);
  };
  const listOf = (shown: { readonly page: number; readonly total: number }, empty: string, rows: ReactNode) =>
    shown.total === 0 ? (
      <EmptyState title={empty} />
    ) : (
      <>
        {rows}
        <Pagination page={shown.page} totalPages={pagesOf(shown).totalPages} onPageChange={turnPage} />
      </>
    );

  const statuses = data.tab === 'alerts' ? ALERT_STATUSES : DELIVERY_STATUSES;
  const isDeliveries = data.tab === 'deliveries';
  const statusSelect =
    data.tab === 'notices' ? null : (
      <Select
        aria-label="Trạng thái"
        className="sm:w-52"
        options={[{ value: ALL, label: 'Tất cả' }, ...statuses]}
        value={data.status ?? ALL}
        onValueChange={(status) => {
          change({ status, page: '1' });
        }}
      />
    );
  return (
    <ListPage
      ref={pageContainer}
      isFitted={isDeliveries}
      title="Cảnh báo vận hành"
      subtitle={
        isDeliveries
          ? undefined
          : 'Bấm vào nút của từng cảnh báo để tới đúng nơi xử lý. Việc xong thì cảnh báo tự đóng.'
      }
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
      filters={isDeliveries ? statusSelect : undefined}
    >
      {data.tab === 'alerts' ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <TopicFilter
            // The pressed topic answers the click at once; its alerts follow.
            topic={next?.pathname === '/alerts' ? topicIn(new URLSearchParams(next.search)) : data.topic}
            openCounts={data.alerts.openCounts}
            hasSystem={data.isOwner || (data.alerts.openCounts.system ?? 0) > 0}
            onChange={(topic) => {
              const wanted = new URLSearchParams(search);
              if (topic) wanted.set('topic', topic);
              else wanted.delete('topic');
              wanted.set('page', '1');
              setSearch(wanted);
            }}
          />
          {statusSelect}
        </div>
      ) : null}
      {data.tab === 'alerts'
        ? listOf(
            data.alerts,
            data.status === 'resolved'
              ? 'Chưa có cảnh báo nào đã xử lý.'
              : 'Không có cảnh báo nào cần xem. Cảnh báo mới về đơn hàng, tồn kho hoặc vận hành sẽ hiện tại đây.',
            <NoticeList items={data.alerts.items}>
              {(alert) => (
                <AlertRow
                  key={alert.id}
                  alert={alert}
                  hasState={data.status === undefined}
                  busyDeliveryId={busyDeliveryId}
                  isSettling={busyAction?.kind === 'alert' && busyAction.id === alert.id}
                  isBusy={isBusy}
                  onRetry={retry}
                  onSettle={() => void resolve(alert.id)}
                />
              )}
            </NoticeList>,
          )
        : null}
      {data.tab === 'notices'
        ? listOf(
            data.notices,
            'Chưa có thông báo nào. Thông báo từ AI và chiến dịch quảng cáo sẽ hiện tại đây.',
            <NoticeList items={data.notices.items}>
              {({ id, subject, message, severity, createdAt, deliveries }) => (
                <NoticeRow
                  key={id}
                  {...SEVERITIES[severity].look}
                  title={subject}
                  badge={<Badge tone={SEVERITIES[severity].tone}>{SEVERITIES[severity].label}</Badge>}
                  createdAt={createdAt}
                  content={message}
                >
                  {deliveries.length > 0 ? (
                    <MessageStates
                      isCompact
                      messages={deliveries}
                      noticeAt={createdAt}
                      busyId={busyDeliveryId}
                      isDisabled={isBusy}
                      onRetry={retry}
                    />
                  ) : (
                    <p className="text-xs text-mist-muted">
                      Không gửi tin: thông báo lặp lại hoặc đã quá số tin trong ngày.
                    </p>
                  )}
                </NoticeRow>
              )}
            </NoticeList>,
          )
        : null}
      {data.tab === 'deliveries' ? (
        <DeliveryTable
          containerRef={pageContainer}
          page={page}
          status={data.status}
          busyDeliveryId={busyDeliveryId}
          isBusy={isBusy}
          reloadKey={reloadKey}
          onRetry={retry}
          onPageChange={turnPage}
        />
      ) : null}
    </ListPage>
  );
};
