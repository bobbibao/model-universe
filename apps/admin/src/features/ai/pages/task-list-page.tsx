import type { operations } from '@mu/api-client';
import { Badge, Button, DataTable, formatDateTime, type IDataTableColumn, ListPage, Tabs, useToast } from '@mu/ui';
import { useRef } from 'react';
import { useSearchParams } from 'react-router';
import { Alert } from '../../../components/feedback/alert';
import { LoadProblem } from '../../../components/feedback/load-problem';
import { useMeasuredList } from '../../../hooks/use-measured-list';
import { paginationOf } from '../../../lib/utils/list-size';
import { assertDone, bodyOf } from '../../../lib/api/api-answer';
import { shopApi } from '../../../lib/api/shop-api';
import { useWrite } from '../../../hooks/use-write';
import { roleLabel } from '../utils/agent-labels';

type Tasks = operations['AdminAgentTasksController_list_v1']['responses'][200]['content']['application/json'];
type Task = Tasks['items'][number];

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

export const Page = () => {
  const [search, setSearch] = useSearchParams();
  const { notify } = useToast();
  const { write, isBusy, problem } = useWrite();
  const pageContainer = useRef<HTMLElement>(null);

  const filter = FILTERS.find(({ value }) => value === search.get('status'))?.value ?? 'OPEN';
  const page = Math.max(1, Math.trunc(Number(search.get('page'))) || 1);

  const show = (status: string, nextPage = 1, replace = false): void => {
    setSearch({ ...(status !== 'OPEN' && { status }), ...(nextPage > 1 && { page: String(nextPage) }) }, { replace });
  };

  const {
    data: tasks,
    isLoading,
    problem: loadProblem,
    reload,
  } = useMeasuredList({
    containerRef: pageContainer,
    page,
    queryKey: filter,
    layoutKey: filter,
    onPageChange: (nextPage) => {
      show(filter, nextPage, true);
    },
    load: async (requestedPage, perPage) => {
      const query = { page: requestedPage, perPage, ...(filter !== 'ALL' && { status: filter }) };
      return bodyOf(await shopApi.GET('/api/v1/admin/agent/tasks', { params: { query } }));
    },
  });

  const setStatus = async ({ id, title }: Task, status: 'OPEN' | 'DONE'): Promise<void> => {
    const { isDone } = await write(async () => {
      assertDone(
        await shopApi.PUT('/api/v1/admin/agent/tasks/{id}/status', { params: { path: { id } }, body: { status } }),
      );
      await reload();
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

  const table = (
    <DataTable
      columns={columns}
      data={tasks?.items ?? []}
      rowKey={({ id }) => id}
      isLoading={isLoading}
      emptyText="Không có công việc nào. Việc AI giao cho các bộ phận sau khi đề xuất được duyệt sẽ hiện tại đây."
      pagination={tasks ? paginationOf(tasks) : undefined}
      onPageChange={(nextPage) => {
        show(filter, nextPage);
      }}
      labels={{ tableRegion: 'Công việc từ AI', recordCount: (count) => `${count} công việc` }}
    />
  );

  return (
    <ListPage
      ref={pageContainer}
      isFitted
      title="Công việc từ AI"
      subtitle="Việc AI nhờ mọi người làm sau khi một đề xuất được duyệt."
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
