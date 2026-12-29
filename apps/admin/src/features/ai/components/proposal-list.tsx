import { Badge, Button, DataTable, formatDateTime, type IDataTableColumn, ListPage, Tabs, useToast } from '@mu/ui';
import { type ReactNode, useEffect, useEffectEvent, useState } from 'react';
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
import { rowsInWindow, TABS_PX } from '../../../lib/utils/list-size';
import { slicePage } from '../../../lib/utils/page-slice';
import { useWrite } from '../../../hooks/use-write';
import { kindLabel, OUTCOMES, severityOf, STAGES } from '../utils/agent-labels';
import {
  detectNow,
  type IProposal,
  loadProposals,
  PROPOSAL_FILTERS,
  type ProposalFilter,
  proposalPath,
} from '../utils/proposal';

/** The agent works on what it found in the background. */
const REFRESH_MS = 10_000;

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
  const { filter, proposals } = useLoaderData<Awaited<ReturnType<ReturnType<typeof proposalLoader>>>>();
  const [, setSearch] = useSearchParams();
  const { role } = useOutletContext<IAdminSession>();
  const { state, revalidate } = useRevalidator();
  const isLoading = useNavigation().state === 'loading';
  const { notify } = useToast();
  const { write, isBusy, problem } = useWrite();
  const [page, setPage] = useState(1);
  const { items, pagination } = slicePage(proposals, page, rowsInWindow(TABS_PX));

  const refresh = useEffectEvent(() => {
    if (document.visibilityState === 'visible' && state === 'idle') void revalidate();
  });
  useEffect(() => {
    const timer = setInterval(() => {
      refresh();
    }, REFRESH_MS);
    return () => {
      clearInterval(timer);
    };
  }, []);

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
      isLoading={isLoading}
      emptyText={filter === 'reviewing' ? 'Không có đề xuất nào chờ duyệt.' : 'Không có đề xuất nào.'}
      pagination={pagination}
      onPageChange={setPage}
      labels={{ tableRegion: title, recordCount: (count) => `${count} đề xuất` }}
    />
  );

  return (
    <ListPage
      isFitted
      title={title}
      actions={
        role === 'ADMIN' ? (
          <Button variant="secondary" isLoading={isBusy} onClick={() => void detect()}>
            Chạy phát hiện ngay
          </Button>
        ) : undefined
      }
      banner={problem ? <Alert>{problem}</Alert> : notice}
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
