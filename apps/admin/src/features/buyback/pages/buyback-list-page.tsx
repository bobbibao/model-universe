import {
  Badge,
  DataTable,
  FilterBar,
  formatDateTime,
  type IDataTableColumn,
  ListPage,
  Money,
  SearchBox,
  Select,
  StatusBadge,
} from '@mu/ui';
import { Link, type LoaderFunctionArgs, useLoaderData, useNavigation, useSearchParams } from 'react-router';
import {
  BUYBACK_STATUS_LABELS,
  BUYBACK_STATUS_LOOKS,
  type BuybackRow,
  type BuybackStatus,
  CONDITION_CASE_STATUS_LABELS,
  isConditionCasePending,
  loadBuybacks,
} from '../utils/buyback';

const ALL = 'all';
const STATUSES = Object.keys(BUYBACK_STATUS_LABELS) as BuybackStatus[];
const KINDS = ['all', 'buyback', 'trade'] as const;
type RequestKind = (typeof KINDS)[number];

const KIND_LABELS: Readonly<Record<RequestKind, string>> = {
  all: 'Thu mua & Đổi hàng',
  buyback: 'Thu mua',
  trade: 'Đổi hàng (Trade)',
};

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const search = new URL(request.url).searchParams;
  const status = STATUSES.find((known) => known === search.get('status'));
  const kind = KINDS.find((known) => known === search.get('kind')) ?? 'all';
  const queryText = search.get('q')?.trim() ?? '';
  const all = await loadBuybacks();
  const needle = queryText.toLocaleLowerCase('vi');
  const items = all.filter((row) => {
    if (status && row.status !== status) return false;
    if (kind === 'trade' && row.tradeProductId === null) return false;
    if (kind === 'buyback' && row.tradeProductId !== null) return false;
    if (!needle) return true;
    const haystack = [row.code, row.asset.name, row.asset.modelCode, row.inboundReference ?? '']
      .join(' ')
      .toLocaleLowerCase('vi');
    return haystack.includes(needle);
  });
  return { status, kind, queryText, items, total: all.length };
};

const COLUMNS: readonly IDataTableColumn<BuybackRow>[] = [
  {
    key: 'code',
    header: 'Hồ sơ',
    isEssential: true,
    className: 'whitespace-nowrap',
    render: ({ id, code, createdAt, tradeProductId }) => (
      <>
        <div className="flex items-center gap-2">
          <Link to={`/buyback/${id}`} className="font-medium hover:underline">
            {code}
          </Link>
          <Badge tone={tradeProductId !== null ? 'brand' : 'neutral'}>
            {tradeProductId !== null ? 'Trade' : 'Thu mua'}
          </Badge>
        </div>
        <span className="block text-xs text-muted dark:text-bodydark">{formatDateTime(createdAt)}</span>
      </>
    ),
  },
  {
    key: 'asset',
    header: 'Mô hình',
    isEssential: true,
    className: 'min-w-52',
    render: ({ asset, inboundReference }) => (
      <div>
        <span className="font-medium">{asset.name}</span>
        <span className="block text-xs text-muted dark:text-bodydark">
          {asset.modelCode}
          {inboundReference ? ` · Vận đơn ${inboundReference}` : ''}
        </span>
      </div>
    ),
  },
  {
    key: 'status',
    header: 'Trạng thái',
    isEssential: true,
    render: (row) => (
      <div className="flex flex-col items-start gap-1">
        <StatusBadge status={BUYBACK_STATUS_LOOKS[row.status]} label={BUYBACK_STATUS_LABELS[row.status]} />
        {isConditionCasePending(row) && row.conditionCaseStatus ? (
          <Badge tone="warning">{CONDITION_CASE_STATUS_LABELS[row.conditionCaseStatus]}</Badge>
        ) : null}
      </div>
    ),
  },
  {
    key: 'offer',
    header: 'Giá (VND)',
    className: 'text-right',
    render: ({ finalOffer, preliminaryOffer, estimate }) => {
      if (finalOffer) {
        return (
          <div className="text-right">
            <Money amountVnd={finalOffer.amountVnd} size="sm" />
            <span className="block text-xs text-muted dark:text-bodydark">Giá chốt</span>
          </div>
        );
      }
      if (preliminaryOffer) {
        return (
          <div className="text-right">
            <Money amountVnd={preliminaryOffer.amountVnd} size="sm" />
            <span className="block text-xs text-muted dark:text-bodydark">Giá sơ bộ</span>
          </div>
        );
      }
      if (estimate && estimate.estimateVnd !== null && estimate.manualReview === null) {
        return (
          <div className="text-right">
            <Money amountVnd={estimate.estimateVnd} size="sm" />
            <span className="block text-xs text-muted dark:text-bodydark">Dự kiến</span>
          </div>
        );
      }
      return <span className="text-xs text-muted dark:text-bodydark">Chờ định giá</span>;
    },
  },
];

export const Page = () => {
  const { status, kind, queryText, items, total } = useLoaderData<typeof loader>();
  const [, setSearch] = useSearchParams();
  const isLoading = useNavigation().state === 'loading';

  const show = (next: {
    readonly status: BuybackStatus | undefined;
    readonly kind: RequestKind;
    readonly q: string;
  }): void => {
    setSearch({
      ...(next.status && { status: next.status }),
      ...(next.kind !== 'all' && { kind: next.kind }),
      ...(next.q.trim() && { q: next.q.trim() }),
    });
  };

  return (
    <ListPage
      title="Thu mua & đổi hàng"
      subtitle={`${items.length} / ${total} yêu cầu`}
      filters={
        <FilterBar className="border-0 bg-transparent p-0 shadow-none dark:bg-transparent">
          <SearchBox
            value={queryText}
            onValueChange={(value) => {
              show({ status, kind, q: value });
            }}
            placeholder="Tìm mã hồ sơ, tên mô hình, vận đơn…"
            aria-label="Tìm yêu cầu thu mua"
            className="sm:w-72"
          />
          <Select
            aria-label="Loại yêu cầu"
            className="sm:w-44"
            value={kind}
            options={KINDS.map((value) => ({ value, label: KIND_LABELS[value] }))}
            onValueChange={(value) => {
              show({ status, kind: KINDS.find((known) => known === value) ?? 'all', q: queryText });
            }}
          />
          <Select
            aria-label="Trạng thái"
            className="sm:w-56"
            value={status ?? ALL}
            options={[
              { value: ALL, label: 'Tất cả trạng thái' },
              ...STATUSES.map((value) => ({ value, label: BUYBACK_STATUS_LABELS[value] })),
            ]}
            onValueChange={(value) => {
              show({ status: STATUSES.find((known) => known === value), kind, q: queryText });
            }}
          />
        </FilterBar>
      }
    >
      <DataTable
        columns={COLUMNS}
        data={items}
        rowKey={({ id }) => id}
        isLoading={isLoading}
        emptyText="Không có yêu cầu thu mua nào phù hợp."
        storageKey="admin-buyback"
        labels={{ tableRegion: 'Danh sách yêu cầu thu mua', recordCount: (count) => `${count} yêu cầu` }}
      />
    </ListPage>
  );
};
