import type { operations } from '@mu/api-client';
import {
  Badge,
  Button,
  ConfirmDialog,
  DataTable,
  FilterBar,
  formatDateTime,
  type IDataTableColumn,
  ListPage,
  Select,
  useDebouncedValue,
  useToast,
} from '@mu/ui';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Alert } from '../../../components/feedback/alert';
import { LoadProblem } from '../../../components/feedback/load-problem';
import { useMeasuredList } from '../../../hooks/use-measured-list';
import { paginationOf } from '../../../lib/utils/list-size';
import { bodyOf } from '../../../lib/api/api-answer';
import { shopApi } from '../../../lib/api/shop-api';
import { useWrite } from '../../../hooks/use-write';
import { TIERS, writeLabel } from '../utils/agent-labels';
import { proposalPath } from '../utils/proposal';

type Actions = operations['AdminAgentActionsController_list_v1']['responses'][200]['content']['application/json'];
type Action = Actions['items'][number];

const SEARCH_DELAY_MS = 400;
const ALL = 'all';

const WRITE_CLASSES = [
  { value: 'shop_change', label: 'Thay đổi cửa hàng', tone: 'warning' },
  { value: 'protective', label: 'Bảo vệ', tone: 'success' },
  { value: 'ingestion', label: 'Nạp dữ liệu', tone: 'neutral' },
] as const;

const APPROVALS: Readonly<Record<string, string>> = {
  admin: 'Quản trị viên tự làm',
  grant: 'Quản trị viên duyệt',
  auto_low: 'Tự động (rủi ro thấp)',
  protective: 'Luôn cho phép',
  ingestion: 'Dữ liệu',
};

const STATUSES: Readonly<
  Record<Action['status'], { readonly label: string; readonly tone: 'success' | 'warning' | 'danger' | 'neutral' }>
> = {
  pending: { label: 'Đang chờ nền tảng', tone: 'warning' },
  applied: { label: 'Đã áp dụng', tone: 'success' },
  reverted: { label: 'Đã hoàn tác', tone: 'neutral' },
  failed: { label: 'Không thành công', tone: 'danger' },
};

const tierLabel = (tier: string): string => Object.entries(TIERS).find(([name]) => name === tier)?.[1].label ?? tier;

const COLUMNS: readonly IDataTableColumn<Action>[] = [
  {
    key: 'createdAt',
    header: 'Thời điểm',
    className: 'whitespace-nowrap',
    render: ({ createdAt }) => formatDateTime(createdAt),
  },
  {
    key: 'endpoint',
    header: 'Thao tác',
    isEssential: true,
    className: 'min-w-64',
    render: ({ endpoint, answer, idempotencyKey, traceId }) => (
      <>
        <span className="font-medium">{writeLabel(endpoint)}</span>
        <span className="block text-xs">{answer.detail}</span>
        <span className="block text-xs break-all text-muted dark:text-bodydark">
          {endpoint} · {idempotencyKey}
          {traceId ? ` · ${traceId}` : null}
        </span>
      </>
    ),
  },
  {
    key: 'writeClass',
    header: 'Loại',
    render: ({ writeClass }) => {
      const known = WRITE_CLASSES.find(({ value }) => value === writeClass);
      return known ? <Badge tone={known.tone}>{known.label}</Badge> : '—';
    },
  },
  {
    key: 'approvalMode',
    header: 'Ai cho phép',
    className: 'min-w-40',
    render: ({ approvalMode, approverUserId, riskTier }) => (
      <>
        {APPROVALS[approvalMode ?? ''] ?? approvalMode ?? '—'}
        {approverUserId === null ? null : (
          <span className="block text-xs text-muted dark:text-bodydark">Quản trị viên #{approverUserId}</span>
        )}
        {riskTier ? <span className="block text-xs text-muted dark:text-bodydark">{tierLabel(riskTier)}</span> : null}
      </>
    ),
  },
  {
    key: 'threadId',
    header: 'Từ đâu',
    render: ({ threadId }) =>
      threadId ? (
        <Link to={proposalPath(threadId)} className="hover:underline">
          {threadId.slice(0, 8)}
        </Link>
      ) : (
        '—'
      ),
  },
  {
    key: 'status',
    header: 'Trạng thái',
    render: ({ status, revertedAt }) => (
      <>
        <Badge tone={STATUSES[status].tone}>{STATUSES[status].label}</Badge>
        {revertedAt ? <span className="mt-1 block text-xs">{formatDateTime(revertedAt)}</span> : null}
      </>
    ),
  },
];

/** Every write of the agent, who allowed it, and the way back. */
export const Page = () => {
  const [searchParams, setSearch] = useSearchParams();
  const { notify } = useToast();
  const { write, problem } = useWrite();
  const pageContainer = useRef<HTMLElement>(null);
  const [reverted, setReverted] = useState<Action>();

  const text = searchParams.get('q')?.trim().slice(0, 100) ?? '';
  const writeClass = WRITE_CLASSES.find(({ value }) => value === searchParams.get('class'))?.value;
  const page = Math.max(1, Math.trunc(Number(searchParams.get('page'))) || 1);
  const [typed, setTyped] = useState(text);

  const show = (
    change: { readonly q?: string; readonly class?: string | undefined; readonly page?: number },
    replace = false,
  ): void => {
    const { q = text, page: nextPage = 1 } = change;
    const wanted = 'class' in change ? change.class : writeClass;
    setSearch(
      { ...(q && { q }), ...(wanted && { class: wanted }), ...(nextPage > 1 && { page: String(nextPage) }) },
      { replace: replace || 'q' in change },
    );
  };
  const wanted = useDebouncedValue(typed.trim(), SEARCH_DELAY_MS);
  const search = useEffectEvent((q: string) => {
    if (q !== text) show({ q });
  });
  useEffect(() => {
    search(wanted);
  }, [wanted]);

  const {
    data: actions,
    isLoading,
    problem: loadProblem,
    reload,
  } = useMeasuredList({
    containerRef: pageContainer,
    page,
    queryKey: JSON.stringify({ text, writeClass }),
    onPageChange: (nextPage) => {
      show({ page: nextPage }, true);
    },
    load: async (requestedPage, perPage) => {
      const query = { page: requestedPage, perPage, ...(text && { text }), ...(writeClass && { writeClass }) };
      return bodyOf(await shopApi.GET('/api/v1/admin/agent/actions', { params: { query } }));
    },
  });

  const revert = async ({ idempotencyKey: key }: Action): Promise<void> => {
    const { isDone } = await write(async () => {
      bodyOf(await shopApi.POST('/api/v1/admin/agent/actions/{key}/revert', { params: { path: { key } } }));
      await reload();
    });
    if (isDone) notify({ tone: 'success', title: 'Đã hoàn tác.' });
  };

  const columns: readonly IDataTableColumn<Action>[] = [
    ...COLUMNS,
    {
      key: 'actions',
      header: <span className="sr-only">Hoàn tác</span>,
      isEssential: true,
      render: (action) =>
        action.canRevert ? (
          <Button
            variant="ghost"
            size="sm"
            aria-label={`Hoàn tác ${writeLabel(action.endpoint)}: ${action.answer.detail}`}
            onClick={() => {
              setReverted(action);
            }}
          >
            Hoàn tác
          </Button>
        ) : null,
    },
  ];

  return (
    <ListPage
      ref={pageContainer}
      isFitted
      title="Nhật ký của AI"
      banner={
        problem || loadProblem ? (
          <div className="space-y-2">
            {problem ? <Alert>{problem}</Alert> : null}
            {loadProblem ? (
              <LoadProblem isLoading={isLoading} onRetry={() => void reload()}>
                {loadProblem}
              </LoadProblem>
            ) : null}
          </div>
        ) : undefined
      }
      filters={
        <FilterBar
          searchValue={typed}
          onSearchChange={setTyped}
          searchPlaceholder="Tìm theo thao tác, mã yêu cầu, đề xuất"
          isSearchLoading={isLoading}
        >
          <Select
            aria-label="Loại thao tác"
            value={writeClass ?? ALL}
            options={[{ value: ALL, label: 'Tất cả loại' }, ...WRITE_CLASSES]}
            onValueChange={(next) => {
              show({ class: next === ALL ? undefined : next });
            }}
          />
        </FilterBar>
      }
    >
      <DataTable
        columns={columns}
        data={actions?.items ?? []}
        rowKey={({ id }) => id}
        isLoading={isLoading}
        emptyText="Chưa có thao tác nào. Mọi thay đổi AI thực hiện trên cửa hàng sẽ được ghi lại tại đây."
        pagination={actions ? paginationOf(actions) : undefined}
        onPageChange={(page) => {
          show({ page });
        }}
        storageKey="admin-agent-actions"
        labels={{ tableRegion: 'Các thao tác của AI', recordCount: (count) => `${count} thao tác` }}
      />
      {reverted ? (
        <ConfirmDialog
          isOpen
          onOpenChange={() => {
            setReverted(undefined);
          }}
          tone="danger"
          title="Hoàn tác thao tác này?"
          description={`${writeLabel(reverted.endpoint)}: ${reverted.answer.detail}. Những gì người khác đã sửa sau đó được giữ nguyên.`}
          confirmLabel="Hoàn tác"
          onConfirm={() => revert(reverted)}
        />
      ) : null}
    </ListPage>
  );
};
