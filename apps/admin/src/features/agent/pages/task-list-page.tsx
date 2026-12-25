import type { operations } from '@mu/api-client';
import { Badge, Button, DataTable, formatDateTime, type IDataTableColumn, ListPage, Tabs, useToast } from '@mu/ui';
import { type LoaderFunctionArgs, useLoaderData, useNavigation, useRevalidator, useSearchParams } from 'react-router';
import { Alert } from '../../../components/feedback/alert';
import { assertDone, bodyOf } from '../../../lib/api/api-answer';
import { shopApi } from '../../../lib/api/shop-api';
import { useWrite } from '../../../hooks/use-write';
import { roleLabel } from '../utils/agent-labels';

type Tasks = operations['AdminAgentTasksController_list_v1']['responses'][200]['content']['application/json'];
type Task = Tasks['items'][number];

const PER_PAGE = 20;
const STATUSES = {
  OPEN: { label: 'Cần làm', tone: 'warning' },
  DONE: { label: 'Hoàn thành', tone: 'success' },
  CANCELLED: { label: 'Đã hủy', tone: 'neutral' },
} as const;
const FILTERS = [
  { value: 'OPEN', label: 'Cần làm' },
  { value: 'DONE', label: 'Hoàn thành' },
  { value: 'CANCELLED', label: 'Đã hủy' },
  { value: 'ALL', label: 'Tất cả' },
] as const;

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const search = new URL(request.url).searchParams;
  const filter = FILTERS.find(({ value }) => value === search.get('status'))?.value ?? 'OPEN';
  const page = Math.max(1, Math.trunc(Number(search.get('page'))) || 1);
  const query = { page, perPage: PER_PAGE, ...(filter !== 'ALL' && { status: filter }) };
  return { filter, tasks: bodyOf(await shopApi.GET('/api/v1/admin/agent/tasks', { params: { query } })) };
};

export const Page = () => {
  const { filter, tasks } = useLoaderData<typeof loader>();
  const [, setSearch] = useSearchParams();
  const { revalidate } = useRevalidator();
  const isLoading = useNavigation().state === 'loading';
  const { notify } = useToast();
  const { write, isBusy, problem } = useWrite();

  const setStatus = async ({ id, title }: Task, status: 'OPEN' | 'DONE'): Promise<void> => {
    const { isDone } = await write(async () => {
      assertDone(
        await shopApi.PUT('/api/v1/admin/agent/tasks/{id}/status', { params: { path: { id } }, body: { status } }),
      );
      await revalidate();
    });
    if (isDone) notify({ tone: 'success', title: `${status === 'DONE' ? 'Đã xong' : 'Đã mở lại'}: ${title}` });
  };

  const columns: readonly IDataTableColumn<Task>[] = [
    {
      key: 'title',
      header: 'Công việc',
      isEssential: true,
      className: 'min-w-64',
      render: ({ title, description }) => (
        <>
          <span className="font-medium">{title}</span>
          {description ? (
            <span className="block text-xs whitespace-pre-line text-muted dark:text-bodydark">{description}</span>
          ) : null}
        </>
      ),
    },
    { key: 'assigneeRole', header: 'Bộ phận', render: ({ assigneeRole }) => roleLabel(assigneeRole) },
    {
      key: 'dueAt',
      header: 'Hạn',
      className: 'whitespace-nowrap',
      render: ({ dueAt }) => (dueAt ? formatDateTime(dueAt) : '—'),
    },
    {
      key: 'status',
      header: 'Trạng thái',
      render: ({ status }) => <Badge tone={STATUSES[status].tone}>{STATUSES[status].label}</Badge>,
    },
    {
      key: 'actions',
      header: <span className="sr-only">Thao tác</span>,
      isEssential: true,
      render: (task) =>
        task.status === 'CANCELLED' ? null : (
          <Button
            variant="ghost"
            size="sm"
            disabled={isBusy}
            aria-label={`${task.status === 'OPEN' ? 'Đánh dấu xong' : 'Mở lại'}: ${task.title}`}
            onClick={() => void setStatus(task, task.status === 'OPEN' ? 'DONE' : 'OPEN')}
          >
            {task.status === 'OPEN' ? 'Đánh dấu xong' : 'Mở lại'}
          </Button>
        ),
    },
  ];

  const show = (status: string, page = 1): void => {
    setSearch({ ...(status !== 'OPEN' && { status }), ...(page > 1 && { page: String(page) }) });
  };

  const table = (
    <DataTable
      columns={columns}
      data={tasks.items}
      rowKey={({ id }) => id}
      isLoading={isLoading}
      emptyText="Không có công việc nào."
      pagination={{
        page: tasks.page,
        total: tasks.total,
        totalPages: Math.max(1, Math.ceil(tasks.total / PER_PAGE)),
      }}
      onPageChange={(page) => {
        show(filter, page);
      }}
      labels={{ tableRegion: 'Công việc từ Agent', recordCount: (count) => `${count} công việc` }}
    />
  );

  return (
    <ListPage
      title="Công việc từ Agent"
      subtitle="Việc Agent nhờ mọi người làm sau khi một đề xuất được duyệt."
      banner={problem ? <Alert>{problem}</Alert> : undefined}
    >
      <Tabs
        value={filter}
        onValueChange={(next) => {
          show(next);
        }}
        listLabel="Lọc theo trạng thái"
        items={FILTERS.map((item) => ({ ...item, content: table }))}
      />
    </ListPage>
  );
};
