import {
  Badge,
  Button,
  ConfirmDialog,
  DataTable,
  formatDateTime,
  type IDataTableColumn,
  ListPage,
  Tabs,
  useToast,
} from '@mu/ui';
import { useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Alert } from '../../../components/feedback/alert';
import { LoadProblem } from '../../../components/feedback/load-problem';
import { useMeasuredList } from '../../../hooks/use-measured-list';
import { useWrite } from '../../../hooks/use-write';
import { assertDone } from '../../../lib/api/api-answer';
import { shopApi } from '../../../lib/api/shop-api';
import { paginationOf } from '../../../lib/utils/list-size';
import { type ApplicationProposal, changeLines, loadProposals } from '../utils/application-proposal';

const STATES = {
  open: { label: 'Chờ duyệt', tone: 'warning' },
  approved: { label: 'Đã duyệt', tone: 'success' },
  rejected: { label: 'Đã từ chối', tone: 'neutral' },
  undone: { label: 'Đã rút lại', tone: 'neutral' },
} as const;
const FILTERS = [
  { value: 'open', label: STATES.open.label },
  { value: 'approved', label: STATES.approved.label },
  { value: 'rejected', label: STATES.rejected.label },
  { value: 'all', label: 'Tất cả' },
] as const;

const COLUMNS: readonly IDataTableColumn<ApplicationProposal>[] = [
  {
    key: 'why',
    header: 'Lý do ứng dụng đưa ra',
    className: 'min-w-56',
    render: ({ why }) => <span className="whitespace-pre-line">{why}</span>,
  },
  {
    key: 'application',
    header: 'Từ',
    className: 'min-w-36',
    render: ({ application, proposedFor, createdAt }) => (
      <>
        {application}
        <span className="block text-xs text-muted dark:text-bodydark">
          thay {proposedFor}, {formatDateTime(createdAt)}
        </span>
      </>
    ),
  },
  {
    key: 'state',
    header: 'Trạng thái',
    render: ({ state, decidedBy }) => (
      <>
        <Badge tone={STATES[state].tone}>{STATES[state].label}</Badge>
        {decidedBy === null ? null : <span className="mt-1 block text-xs">{decidedBy}</span>}
      </>
    ),
  },
];

/** Prices and counts that Claude or ChatGPT proposed. Nothing changes before somebody approves it here. */
export const Page = () => {
  const [search, setSearch] = useSearchParams();
  const pageContainer = useRef<HTMLElement>(null);
  const filter = FILTERS.find(({ value }) => value === search.get('state'))?.value ?? 'open';
  const page = Math.max(1, Math.trunc(Number(search.get('page'))) || 1);

  const show = (state: string, nextPage = 1, replace = false): void => {
    setSearch({ ...(state !== 'open' && { state }), ...(nextPage > 1 && { page: String(nextPage) }) }, { replace });
  };

  const {
    data: proposals,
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
    load: (requestedPage, perPage) =>
      loadProposals({ page: requestedPage, perPage, ...(filter !== 'all' && { state: filter }) }),
  });
  const { notify } = useToast();
  const { write, headersFor, isBusy, problem } = useWrite();
  const [asked, setAsked] = useState<ApplicationProposal>();

  const decide = async ({ id, productName }: ApplicationProposal, decision: 'approve' | 'reject'): Promise<void> => {
    const { isDone } = await write(async () => {
      const path = { proposalId: id };
      assertDone(
        decision === 'approve'
          ? await shopApi.POST('/api/v1/admin/application-proposals/{proposalId}/approve', {
              params: { path, header: headersFor({ id, decision }) },
            })
          : await shopApi.POST('/api/v1/admin/application-proposals/{proposalId}/reject', { params: { path } }),
      );
    });
    setAsked(undefined);
    if (isDone)
      notify({ tone: 'success', title: `${decision === 'approve' ? 'Đã duyệt' : 'Đã từ chối'}: ${productName}` });
    // A refusal means that something is another one now.
    await reload();
  };

  const columns: readonly IDataTableColumn<ApplicationProposal>[] = [
    {
      key: 'proposal',
      header: 'Đề xuất',
      isEssential: true,
      // One column, so that a phone shows the numbers and the answers without scrolling sideways.
      className: 'min-w-76',
      render: (proposal) => (
        <>
          <Link to={`/products/${proposal.productId}`} className="font-medium hover:underline">
            {proposal.productName}
          </Link>
          <span className="block text-xs text-muted dark:text-bodydark">{proposal.sku}</span>
          {changeLines(proposal).map((line, index) => (
            <span
              key={line}
              className={index === 0 ? 'mt-1 block font-medium' : 'block text-xs text-muted dark:text-bodydark'}
            >
              {line}
            </span>
          ))}
          {proposal.state === 'open' ? (
            <span className="mt-2 flex gap-2">
              <Button
                size="sm"
                disabled={isBusy || proposal.isOutdated}
                aria-label={`Duyệt: ${proposal.productName}`}
                onClick={() => {
                  setAsked(proposal);
                }}
              >
                Duyệt
              </Button>
              <Button
                size="sm"
                variant="secondary"
                disabled={isBusy}
                aria-label={`Từ chối: ${proposal.productName}`}
                onClick={() => void decide(proposal, 'reject')}
              >
                Từ chối
              </Button>
            </span>
          ) : null}
          {proposal.isOutdated ? (
            <span className="mt-1 block text-xs text-danger">Số liệu đã đổi, không duyệt được</span>
          ) : null}
        </>
      ),
    },
    ...COLUMNS,
  ];

  const table = (
    <DataTable
      columns={columns}
      data={proposals?.items ?? []}
      rowKey={({ id }) => String(id)}
      isLoading={isLoading}
      emptyText={filter === 'open' ? 'Không có đề xuất nào chờ duyệt.' : 'Không có đề xuất nào.'}
      pagination={proposals && paginationOf(proposals)}
      onPageChange={(nextPage) => {
        show(filter, nextPage);
      }}
      labels={{ tableRegion: 'Đề xuất từ ứng dụng', recordCount: (count) => `${count} đề xuất` }}
    />
  );

  return (
    <ListPage
      ref={pageContainer}
      isFitted
      title="Đề xuất từ ứng dụng"
      subtitle="Giá và tồn kho mà Claude hoặc ChatGPT đề xuất. Chưa có gì thay đổi cho tới khi bạn duyệt."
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
      {asked ? (
        <ConfirmDialog
          isOpen
          onOpenChange={() => {
            setAsked(undefined);
          }}
          title={`Duyệt đề xuất cho ${asked.productName}?`}
          description={`${changeLines(asked).join('. ')}. Áp dụng ngay cho cửa hàng.`}
          confirmLabel="Duyệt"
          onConfirm={() => decide(asked, 'approve')}
        />
      ) : null}
    </ListPage>
  );
};
