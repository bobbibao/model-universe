import { Button, DataTable, formatDateTime, type IDataTableColumn, ListPage } from '@mu/ui';
import { useRef } from 'react';
import { Link, useSearchParams } from 'react-router';
import { LoadProblem } from '../../../components/feedback/load-problem';
import { useMeasuredList } from '../../../hooks/use-measured-list';
import { paginationOf } from '../../../lib/utils/list-size';
import { CHANNELS, type Draft, draftPath, DRAFTS_PATH, fetchDrafts, statusOf } from '../utils/draft';
import { MarketingStatusBadge } from '../components/marketing-status';

const COLUMNS: readonly IDataTableColumn<Draft>[] = [
  {
    key: 'name',
    header: 'Chiến dịch',
    isEssential: true,
    className: 'min-w-56',
    render: ({ id, content }) => (
      <Link to={draftPath(id)} className="line-clamp-1 font-medium hover:underline">
        {content.name}
      </Link>
    ),
  },
  { key: 'channel', header: 'Kênh', render: ({ content }) => CHANNELS[content.channel] },
  { key: 'status', header: 'Trạng thái', render: (draft) => <MarketingStatusBadge status={statusOf(draft)} /> },
  {
    key: 'updatedAt',
    header: 'Cập nhật',
    className: 'whitespace-nowrap',
    render: ({ updatedAt }) => formatDateTime(updatedAt),
  },
];

/** The posts and ads that admins write themselves. */
export const Page = () => {
  const [search, setSearch] = useSearchParams();
  const pageContainer = useRef<HTMLElement>(null);
  const page = Math.max(1, Math.trunc(Number(search.get('page'))) || 1);

  const {
    data: drafts,
    isLoading,
    problem,
    reload,
  } = useMeasuredList({
    containerRef: pageContainer,
    page,
    queryKey: '',
    onPageChange: (nextPage) => {
      setSearch(nextPage > 1 ? { page: String(nextPage) } : {}, { replace: true });
    },
    load: fetchDrafts,
  });

  return (
    <ListPage
      ref={pageContainer}
      isFitted
      title="Chiến dịch của nhân viên"
      banner={
        problem ? (
          <LoadProblem isLoading={isLoading} onRetry={() => void reload()}>
            {problem}
          </LoadProblem>
        ) : undefined
      }
      actions={
        <Button asChild>
          <Link to={`${DRAFTS_PATH}/new`}>Chiến dịch mới</Link>
        </Button>
      }
    >
      <DataTable
        columns={COLUMNS}
        data={drafts?.items ?? []}
        rowKey={({ id }) => id}
        isRowLink
        isLoading={isLoading}
        emptyText="Chưa có chiến dịch nào. Hãy bắt đầu với một bản nháp mới."
        pagination={drafts ? paginationOf(drafts) : undefined}
        onPageChange={(next) => {
          setSearch(next > 1 ? { page: String(next) } : {});
        }}
        labels={{ tableRegion: 'Các chiến dịch', recordCount: (count) => `${count} chiến dịch` }}
      />
    </ListPage>
  );
};
