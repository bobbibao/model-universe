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
import { useEffect, useEffectEvent, useState } from 'react';
import {
  Link,
  type LoaderFunctionArgs,
  useLoaderData,
  useNavigation,
  useRevalidator,
  useSearchParams,
} from 'react-router';
import { Alert } from '../../../components/feedback/alert';
import { paginationOf, rowsInWindow } from '../../../lib/utils/list-size';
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

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const search = new URL(request.url).searchParams;
  const text = search.get('q')?.trim().slice(0, 100) ?? '';
  const writeClass = WRITE_CLASSES.find(({ value }) => value === search.get('class'))?.value;
  const page = Math.max(1, Math.trunc(Number(search.get('page'))) || 1);
  const query = { page, perPage: rowsInWindow(), ...(text && { text }), ...(writeClass && { writeClass }) };
  const actions = bodyOf(await shopApi.GET('/api/v1/admin/agent/actions', { params: { query } }));
  return { text, writeClass, actions };
};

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
  const { text, writeClass, actions } = useLoaderData<typeof loader>();
  const [, setSearch] = useSearchParams();
  const { revalidate } = useRevalidator();
  const isLoading = useNavigation().state === 'loading';
  const { notify } = useToast();
  const { write, problem } = useWrite();
  const [reverted, setReverted] = useState<Action>();
  const [typed, setTyped] = useState(text);

  const show = (change: { readonly q?: string; readonly class?: string | undefined; readonly page?: number }): void => {
    const { q = text, page = 1 } = change;
    const wanted = 'class' in change ? change.class : writeClass;
    setSearch({ ...(q && { q }), ...(wanted && { class: wanted }), ...(page > 1 && { page: String(page) }) });
  };
  const wanted = useDebouncedValue(typed.trim(), SEARCH_DELAY_MS);
  const search = useEffectEvent((q: string) => {
    if (q !== text) show({ q });
  });
  useEffect(() => {
    search(wanted);
  }, [wanted]);

  const revert = async ({ idempotencyKey: key }: Action): Promise<void> => {
    const { isDone } = await write(async () => {
      bodyOf(await shopApi.POST('/api/v1/admin/agent/actions/{key}/revert', { params: { path: { key } } }));
      await revalidate();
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
      isFitted
      title="Nhật ký của AI"
      banner={problem ? <Alert>{problem}</Alert> : undefined}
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
        data={actions.items}
        rowKey={({ id }) => id}
        isLoading={isLoading}
        emptyText="Chưa có thao tác nào."
        pagination={paginationOf(actions)}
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
