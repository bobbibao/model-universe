import type { operations } from '@mu/api-client';
import { DataTable, formatDateTime, type IDataTableColumn } from '@mu/ui';
import { Link, useSearchParams } from 'react-router';
import { bodyOf } from '../../../lib/api/api-answer';
import { shopApi } from '../../../lib/api/shop-api';
import { paginationOf } from '../../../lib/utils/list-size';

type ApplicationWork =
  operations['AdminAuditEventsController_list_v1']['responses'][200]['content']['application/json'];
type DoneWork = ApplicationWork['items'][number];

const PER_PAGE = 10;
/** What the audit log calls everything an application did, for an admin (`adminMcp.`) or a customer (`accountMcp.`). */
const ACTION = 'Mcp.';
/** The work that has a tool of its own; the rest says in its details what it was. */
const TOOLS: Readonly<Record<string, string>> = {
  'adminMcp.add': 'Thêm sản phẩm nháp',
  'adminMcp.edit': 'Sửa nội dung sản phẩm',
  'adminMcp.propose_price': 'Đề xuất giá',
  'adminMcp.propose_stock': 'Đề xuất tồn kho',
  'adminMcp.undo': 'Hoàn tác một thay đổi',
};

export const loadApplicationWork = async (page: number): Promise<ApplicationWork> =>
  bodyOf(
    await shopApi.GET('/api/v1/admin/audit/events', {
      params: { query: { action: ACTION, isByApplication: 'true', page, perPage: PER_PAGE } },
    }),
  );

const workText = ({ action, details, entityId }: DoneWork): string => {
  const what = details?.what;
  return TOOLS[action] ?? (typeof what === 'string' ? what : (entityId ?? action));
};

const COLUMNS: readonly IDataTableColumn<DoneWork>[] = [
  {
    key: 'what',
    header: 'Việc đã làm',
    isEssential: true,
    className: 'min-w-56',
    render: (work) => (
      <>
        {work.entityType === 'product' && work.entityId !== null ? (
          <Link to={`/products/${work.entityId}`} className="font-medium hover:underline">
            {workText(work)}
          </Link>
        ) : (
          <span className="font-medium">{workText(work)}</span>
        )}
        {work.details?.hasCode === true ? (
          <span className="block text-xs text-muted dark:text-bodydark">Đã xác nhận bằng mã 6 số</span>
        ) : null}
      </>
    ),
  },
  {
    key: 'application',
    header: 'Ứng dụng',
    className: 'min-w-36',
    render: ({ application, actorName }) => (
      <>
        {application}
        <span className="block text-xs text-muted dark:text-bodydark">thay {actorName}</span>
      </>
    ),
  },
  {
    key: 'occurredAt',
    header: 'Thời điểm',
    className: 'whitespace-nowrap',
    render: ({ occurredAt }) => formatDateTime(occurredAt),
  },
];

/** Which application did what, and for whom. The page of the audit log has the rest. */
export const ApplicationLog = ({ work }: { readonly work: ApplicationWork }) => {
  const [, setSearch] = useSearchParams();
  return (
    <DataTable
      title="Ứng dụng đã làm gì"
      columns={COLUMNS}
      data={work.items}
      rowKey={({ id }) => id}
      emptyText="Chưa có ứng dụng nào thay đổi gì."
      pagination={paginationOf(work)}
      onPageChange={(page) => {
        setSearch({ page: String(page) }, { preventScrollReset: true });
      }}
      labels={{ tableRegion: 'Ứng dụng đã làm gì', recordCount: (count) => `${count} việc` }}
    />
  );
};
