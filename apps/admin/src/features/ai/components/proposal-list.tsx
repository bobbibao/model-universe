import { Badge, Button, DataTable, formatDateTime, type IDataTableColumn, ListPage, Tabs, useToast } from '@mu/ui';
import { type ReactNode, useRef, useState } from 'react';
import {
  Link,
  type LoaderFunctionArgs,
  useLoaderData,
  useNavigation,
  useRevalidator,
  useSearchParams,
  useOutletContext,
} from 'react-router';
import type { IAdminSession } from '../../session/utils/session';
import { Alert } from '../../../components/feedback/alert';
import { LoadProblem } from '../../../components/feedback/load-problem';
import { useTablePageSize } from '../../../hooks/use-table-page-size';
import { PHONE_ROWS } from '../../../lib/utils/list-size';
import { slicePage } from '../../../lib/utils/page-slice';
import { useWrite } from '../../../hooks/use-write';
import { useFreshProposals } from '../hooks/use-fresh-proposals';
import { kindLabel, OUTCOMES, severityOf, STAGES } from '../utils/agent-labels';
import {
  detectNow,
  type IProposal,
  loadProposals,
  PROPOSAL_FILTERS,
  type ProposalFilter,
  proposalPath,
} from '../utils/proposal';

const FILTER_LABELS: Readonly<Record<ProposalFilter, string>> = {
  reviewing: 'Chờ duyệt',
  active: 'Đang xử lý',
  closed: 'Đã đóng',
  all: 'Tất cả',
};

export const proposalLoader =
  (usual: ProposalFilter) =>
  async ({ request }: LoaderFunctionArgs) => {
    const asked = new URL(request.url).searchParams.get('status');
    const filter = PROPOSAL_FILTERS.find((name) => name === asked) ?? usual;
    return { filter, proposals: await loadProposals(filter) };
  };

const COLUMNS: readonly IDataTableColumn<IProposal>[] = [
  {
    key: 'title',
    header: 'Vấn đề',
    isEssential: true,
    className: 'min-w-64',
    render: ({ id, title, kind, values }) => (
      <>
        <Link to={proposalPath(id)} className="font-medium hover:underline">
          {title ?? kindLabel(kind)}
        </Link>
        <span className="block text-xs text-muted dark:text-bodydark">{values.opportunity?.summary}</span>
      </>
    ),
  },
  { key: 'kind', header: 'Loại', render: ({ kind }) => kindLabel(kind) },
  {
    key: 'severity',
    header: 'Mức độ',
    render: ({ severity }) => <Badge tone={severityOf(severity).tone}>{severityOf(severity).label}</Badge>,
  },
  {
    key: 'stage',
    header: 'Trạng thái',
    render: ({ status, values: { stage, outcome } }) => {
      const shown = status === 'interrupted' ? 'reviewing' : stage;
      return (
        <>
          {shown ? <Badge tone={STAGES[shown].tone}>{STAGES[shown].label}</Badge> : '—'}
          {outcome ? <span className="mt-1 block text-xs">{OUTCOMES[outcome]}</span> : null}
          {status === 'error' ? <span className="mt-1 block text-xs text-danger">Lỗi, sẽ thử lại lượt sau</span> : null}
        </>
      );
    },
  },
  {
    key: 'updatedAt',
    header: 'Cập nhật',
    className: 'whitespace-nowrap',
    render: ({ updatedAt }) => formatDateTime(updatedAt),
  },
];

interface IProposalListProps {
  readonly title: string;
  /** The filter without one in the address. */
  readonly usual: ProposalFilter;
  /** Something else that waits, above the list. */
  readonly notice?: ReactNode;
}

/** What the agent found and proposes. */
export const ProposalList = ({ title, usual, notice }: IProposalListProps) => {
  const { filter, proposals: loaded } = useLoaderData<Awaited<ReturnType<ReturnType<typeof proposalLoader>>>>();
  const [, setSearch] = useSearchParams();
  const { role } = useOutletContext<IAdminSession>();
  const { revalidate } = useRevalidator();
  const { proposals, problem: loadProblem, isRefreshing, refresh } = useFreshProposals(filter, loaded);
  const isLoading = useNavigation().state === 'loading';
  const { notify } = useToast();
  const { write, isBusy, problem } = useWrite();
  const pageContainer = useRef<HTMLElement>(null);
  const [page, setPage] = useState(1);
  const pageSize = useTablePageSize(pageContainer, {
    page,
    layoutKey: filter,
    onPageSizeChange: (nextPage) => {
      setPage(nextPage);
    },
  });
  const { items, pagination } = slicePage(proposals, page, pageSize || PHONE_ROWS);

  const detect = async (): Promise<void> => {
    const { isDone } = await write(async () => {
      await detectNow();
      await revalidate();
    });
    if (isDone) notify({ tone: 'success', title: 'Đã chạy lượt phát hiện.' });
  };

  const table = (
    <DataTable
      columns={COLUMNS}
      data={items}
      rowKey={({ id }) => id}
      isRowLink
      isLoading={isLoading}
      emptyText={
        filter === 'reviewing'
          ? 'Không có đề xuất nào chờ duyệt. Đề xuất mới AI phát hiện cần bạn xem xét sẽ hiện tại đây.'
          : 'Không có đề xuất nào. Các đề xuất cải tiến của AI sẽ hiện tại đây.'
      }
      pagination={pagination}
      onPageChange={setPage}
      labels={{ tableRegion: title, recordCount: (count) => `${count} đề xuất` }}
    />
  );

  return (
    <ListPage
      ref={pageContainer}
      isFitted
      title={title}
      actions={
        role === 'ADMIN' ? (
          <Button variant="secondary" isLoading={isBusy} onClick={() => void detect()}>
            Chạy phát hiện ngay
          </Button>
        ) : undefined
      }
      banner={
        problem || loadProblem || notice ? (
          <div className="space-y-2">
            {notice}
            {problem ? <Alert>{problem}</Alert> : null}
            {loadProblem ? (
              <LoadProblem isLoading={isRefreshing} onRetry={() => void refresh()}>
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
          setPage(1);
          setSearch(next === usual ? {} : { status: next });
        }}
        listLabel="Lọc theo trạng thái"
        items={PROPOSAL_FILTERS.map((value) => ({ value, label: FILTER_LABELS[value], content: table }))}
      />
    </ListPage>
  );
};
