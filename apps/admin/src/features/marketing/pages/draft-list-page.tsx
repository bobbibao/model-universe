import { Button, DataTable, formatDateTime, type IDataTableColumn, ListPage } from '@mu/ui';
import { Link, useLoaderData, useNavigation, useSearchParams } from 'react-router';
import { CHANNELS, type Draft, draftPath, DRAFTS_PATH, loadDrafts, statusOf } from '../utils/draft';
import { PER_PAGE } from '../utils/marketing';
import { MarketingStatusBadge } from '../components/marketing-status';

export { loadDrafts as loader };

const COLUMNS: readonly IDataTableColumn<Draft>[] = [
  {
    key: 'name',
    header: 'Chiến dịch',
    isEssential: true,
    className: 'min-w-56',
    render: ({ id, content }) => (
      <Link to={draftPath(id)} className="font-medium hover:underline">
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
  const { items, page, total } = useLoaderData<typeof loadDrafts>();
  const [, setSearch] = useSearchParams();
  return (
    <ListPage
      title="Chiến dịch của nhân viên"
      actions={
        <Button asChild>
          <Link to={`${DRAFTS_PATH}/new`}>Chiến dịch mới</Link>
        </Button>
      }
    >
      <DataTable
        columns={COLUMNS}
        data={items}
        rowKey={({ id }) => id}
        isLoading={useNavigation().state === 'loading'}
        emptyText="Chưa có chiến dịch nào. Hãy bắt đầu với một bản nháp mới."
        pagination={{ page, total, totalPages: Math.max(1, Math.ceil(total / PER_PAGE)) }}
        onPageChange={(next) => {
          setSearch({ page: String(next) });
        }}
        labels={{ tableRegion: 'Các chiến dịch', recordCount: (count) => `${count} chiến dịch` }}
      />
    </ListPage>
  );
};
