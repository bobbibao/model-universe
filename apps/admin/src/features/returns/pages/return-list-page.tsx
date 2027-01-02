import {
  Button,
  DataTable,
  FilterBar,
  formatDateTime,
  type IDataTableColumn,
  ListPage,
  Select,
  StatusBadge,
} from '@mu/ui';
import { useRef } from 'react';
import { Link, useOutletContext, useSearchParams } from 'react-router';
import { LoadProblem } from '../../../components/feedback/load-problem';
import { useSearchText } from '../../../hooks/use-search-text';
import { useMeasuredList } from '../../../hooks/use-measured-list';
import { bodyOf } from '../../../lib/api/api-answer';
import { shopApi } from '../../../lib/api/shop-api';
import { paginationOf } from '../../../lib/utils/list-size';
import { orderCode, orderPath } from '../../orders/utils/order';
import type { IAdminSession } from '../../session/utils/session';
import {
  caseName,
  REASON_LABELS,
  type ReturnRow,
  type ReturnTurn,
  STAGE_LABELS,
  STAGE_LOOKS,
  TURN_LABELS,
} from '../utils/return';

const ALL = 'all';
const TURNS = Object.keys(TURN_LABELS) as ReturnTurn[];
/** The list opens on what somebody has to look at. */
const WAITING: ReturnTurn = 'shop';

const COLUMNS: readonly IDataTableColumn<ReturnRow>[] = [
  {
    key: 'id',
    header: 'Mã khiếu nại',
    isEssential: true,
    className: 'whitespace-nowrap',
    render: ({ id, code, createdAt }) => (
      <div className="relative flex flex-col justify-center max-sm:min-h-11">
        <Link to={`/returns/${id}`} className="font-medium after:absolute after:inset-0 hover:underline">
          {caseName({ id, code })}
        </Link>
        <span className="block text-xs text-muted dark:text-bodydark">{formatDateTime(createdAt)}</span>
      </div>
    ),
  },
  {
    key: 'orderId',
    header: 'Đơn hàng',
    className: 'whitespace-nowrap',
    render: ({ orderId }) => (
      <Link to={orderPath(orderId)} className="inline-flex items-center hover:underline max-sm:min-h-11">
        {orderCode(orderId)}
      </Link>
    ),
  },
  {
    key: 'customer',
    header: 'Khách hàng',
    className: 'max-w-36 sm:max-w-48',
    render: ({ customer }) => (
      <span className="block truncate" title={customer?.name}>
        {customer?.name ?? '—'}
      </span>
    ),
  },
  {
    key: 'lines',
    header: 'Mô hình cần hỗ trợ',
    isEssential: true,
    className: 'min-w-40 max-w-52 sm:min-w-56 sm:max-w-72',
    render: ({ lines: [first, ...others] }) =>
      first ? (
        <>
          <span className="line-clamp-1" title={`${first.productName} × ${first.quantity}`}>
            {first.productName} × {first.quantity}
          </span>
          <span className="line-clamp-1 text-xs text-muted dark:text-bodydark">
            {REASON_LABELS[first.reason]}
            {others.length > 0 ? ` · và ${others.length} mô hình khác` : null}
          </span>
        </>
      ) : (
        '—'
      ),
  },
  {
    key: 'stage',
    header: 'Trạng thái',
    isEssential: true,
    render: ({ stage }) => <StatusBadge status={STAGE_LOOKS[stage]} label={STAGE_LABELS[stage]} />,
  },
];

interface IReturnQuery {
  readonly turn: ReturnTurn | undefined;
  readonly q: string;
  readonly page: number;
}

export const Page = () => {
  const { role } = useOutletContext<IAdminSession>();
  const [search, setSearch] = useSearchParams();
  const pageContainer = useRef<HTMLElement>(null);

  const queryText = search.get('q')?.trim() ?? '';
  // Who looks for a code wants it wherever it is.
  const asked = search.get('status') ?? (queryText ? ALL : WAITING);
  const turn = TURNS.find((known) => known === asked);
  const page = Math.max(1, Math.trunc(Number(search.get('page'))) || 1);

  const show = (change: Partial<IReturnQuery>, replace = false): void => {
    const next = { turn, q: queryText, page: 1, ...change };
    // Looking for a code starts in all of them, and ends where the list opens.
    if ('q' in change) next.turn = next.q ? undefined : WAITING;
    const usual = next.q ? undefined : WAITING;
    setSearch(
      {
        ...(next.turn !== usual && { status: next.turn ?? ALL }),
        ...(next.q && { q: next.q }),
        ...(next.page > 1 && { page: String(next.page) }),
      },
      { replace: replace || 'q' in change },
    );
  };
  const [text, setText] = useSearchText(queryText, (q) => {
    show({ q });
  });

  const {
    data: returns,
    isLoading,
    problem,
    reload,
  } = useMeasuredList({
    containerRef: pageContainer,
    page,
    queryKey: `${turn ?? ALL} ${queryText}`,
    onPageChange: (nextPage) => {
      show({ page: nextPage }, true);
    },
    load: async (requestedPage, perPage) => {
      const query = { page: requestedPage, perPage, ...(turn && { turn }), ...(queryText && { q: queryText }) };
      return bodyOf(await shopApi.GET('/api/v1/admin/returns', { params: { query } }));
    },
  });

  return (
    <ListPage
      ref={pageContainer}
      isFitted
      title="Khiếu nại và đổi trả"
      actions={
        role === 'ADMIN' ? (
          <Button asChild>
            <Link to="/returns/new">+ Mở khiếu nại</Link>
          </Button>
        ) : undefined
      }
      banner={
        problem ? (
          <LoadProblem isLoading={isLoading} onRetry={() => void reload()}>
            {problem}
          </LoadProblem>
        ) : undefined
      }
      filters={
        <FilterBar
          className="border-0 bg-transparent p-0 shadow-none dark:bg-transparent"
          searchValue={text}
          onSearchChange={setText}
          searchPlaceholder="Tìm mã khiếu nại hoặc mã đơn, như KN12, MU120"
          isSearchLoading={isLoading}
        >
          <Select
            aria-label="Trạng thái"
            className="sm:w-52"
            value={turn ?? ALL}
            options={[
              { value: ALL, label: 'Tất cả trạng thái' },
              ...TURNS.map((value) => ({ value, label: TURN_LABELS[value] })),
            ]}
            onValueChange={(value) => {
              show({ turn: TURNS.find((known) => known === value) });
            }}
          />
        </FilterBar>
      }
    >
      <DataTable
        columns={COLUMNS}
        data={returns?.items ?? []}
        rowKey={({ id }) => id}
        isRowLink
        isLoading={isLoading}
        emptyText={
          queryText
            ? 'Không có khiếu nại nào với mã này.'
            : 'Chưa có khiếu nại nào ở đây. Khiếu nại và yêu cầu đổi trả của khách sẽ hiện tại đây.'
        }
        pagination={returns ? paginationOf(returns) : undefined}
        onPageChange={(next) => {
          show({ page: next });
        }}
        storageKey="admin-returns"
        labels={{ tableRegion: 'Danh sách khiếu nại', recordCount: (count) => `${count} khiếu nại` }}
      />
    </ListPage>
  );
};
