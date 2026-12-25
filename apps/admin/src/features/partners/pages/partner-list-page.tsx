import {
  DataTable,
  FilterBar,
  formatDate,
  type IDataTableColumn,
  ListPage,
  Money,
  SearchBox,
  Select,
  StatCard,
  StatusBadge,
} from '@mu/ui';
import { Link, type LoaderFunctionArgs, useLoaderData, useNavigation, useSearchParams } from 'react-router';
import { useSearchText } from '../../../hooks/use-search-text';
import {
  type IPartnerQuery,
  loadPartners,
  PAGE_SIZE,
  PARTNER_STATUS_KEYS,
  PARTNER_STATUSES,
  partnerPath,
  type PartnerRow,
  partnerSearch,
  type PartnerStatus,
} from '../utils/partner';

const ALL = 'all';

const SUMMARY_CARDS: readonly {
  readonly key: string;
  readonly label: string;
  readonly statuses: readonly PartnerStatus[];
}[] = [
  { key: 'submitted', label: 'Chờ duyệt', statuses: ['submitted'] },
  { key: 'changes_requested', label: 'Cần bổ sung', statuses: ['changes_requested'] },
  { key: 'verified', label: 'Đang hoạt động', statuses: ['verified'] },
  { key: 'attention', label: 'Hạn chế / Tạm ngưng', statuses: ['restricted', 'suspended'] },
];

export const loader = ({ request }: LoaderFunctionArgs) => loadPartners(request.url);

export const Page = () => {
  const { query, queue } = useLoaderData<typeof loader>();
  const [, setSearch] = useSearchParams();
  const isLoading = useNavigation().state === 'loading';

  const show = (changes: Partial<IPartnerQuery>): void => {
    setSearch(partnerSearch({ ...query, page: 1, ...changes }));
  };

  const [text, setText] = useSearchText(query.q, (q) => {
    show({ q });
  });

  const columns: readonly IDataTableColumn<PartnerRow>[] = [
    {
      key: 'displayName',
      header: 'Đối tác',
      isEssential: true,
      className: 'min-w-52',
      render: ({ id, displayName, createdAt }) => (
        <>
          <Link to={partnerPath(id)} className="font-medium hover:underline">
            {displayName}
          </Link>
          <span className="block text-xs text-muted dark:text-bodydark">
            #{id} · Gửi {formatDate(createdAt)}
          </span>
        </>
      ),
    },
    {
      key: 'status',
      header: 'Trạng thái',
      isEssential: true,
      render: ({ status }) => (
        <StatusBadge status={PARTNER_STATUSES[status].look} label={PARTNER_STATUSES[status].label} />
      ),
    },
    {
      key: 'verification',
      header: 'Xác minh',
      render: ({ identityVerifiedAt, bankVerifiedAt, isBankChangePending }) => (
        <div className="space-y-0.5 text-xs">
          <p className={identityVerifiedAt ? 'text-success' : 'text-muted dark:text-bodydark'}>
            Danh tính: {identityVerifiedAt ? 'Đã xác minh' : 'Chưa xác minh'}
          </p>
          <p className={isBankChangePending ? 'text-warning' : bankVerifiedAt ? 'text-success' : 'text-muted'}>
            Tài khoản: {isBankChangePending ? 'Chờ duyệt đổi TK' : bankVerifiedAt ? 'Đã xác minh' : 'Chưa xác minh'}
          </p>
        </div>
      ),
    },
    {
      key: 'listings',
      header: 'Tin đăng',
      render: ({ id }) => {
        const counts = queue.listings[String(id)] ?? {};
        const total = Object.values(counts).reduce((sum, count) => sum + count, 0);
        if (total === 0) return <span className="text-muted dark:text-bodydark">Chưa có tin</span>;
        const activeCount = (counts.approved ?? 0) + (counts.published ?? 0);
        const reviewCount = counts.review ?? 0;
        return (
          <div className="space-y-0.5 text-xs">
            <p className="font-medium">
              {activeCount}/{total} tin đã duyệt
            </p>
            {reviewCount > 0 ? <p className="text-warning">{reviewCount} chờ duyệt</p> : null}
          </div>
        );
      },
    },
    {
      key: 'limits',
      header: 'Hạn mức',
      className: 'whitespace-nowrap',
      render: ({ maxListings, maxListingValueVnd }) =>
        maxListings === null ? (
          <span className="text-muted dark:text-bodydark">Chưa cấp</span>
        ) : (
          <div className="space-y-0.5 text-xs">
            <p className="font-medium">Tối đa {maxListings} tin</p>
            {maxListingValueVnd !== null ? (
              <p className="text-muted dark:text-bodydark">
                <Money amountVnd={maxListingValueVnd} size="xs" /> / tin
              </p>
            ) : null}
          </div>
        ),
    },
    {
      key: 'updatedAt',
      header: 'Cập nhật',
      className: 'whitespace-nowrap',
      render: ({ updatedAt }) => formatDate(updatedAt),
    },
  ];

  const totalPages = Math.max(1, Math.ceil(queue.count / PAGE_SIZE));

  return (
    <ListPage
      title="Đối tác"
      subtitle={`${queue.count} hồ sơ đối tác`}
      filters={
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {SUMMARY_CARDS.map(({ key, label, statuses }) => {
              const count = statuses.reduce((sum, status) => sum + (queue.summary[status] ?? 0), 0);
              const filterTarget = statuses[0];
              const isActive = statuses.length === 1 && query.status === filterTarget;
              return (
                <button
                  key={key}
                  type="button"
                  aria-pressed={isActive}
                  className="text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
                  onClick={() => {
                    show({ status: isActive ? undefined : filterTarget });
                  }}
                >
                  <StatCard
                    label={label}
                    value={String(count)}
                    className={isActive ? 'border-brand ring-1 ring-brand' : undefined}
                  />
                </button>
              );
            })}
          </div>
          <FilterBar className="border-0 bg-transparent p-0 shadow-none dark:bg-transparent">
            <SearchBox
              aria-label="Tìm đối tác"
              placeholder="Tìm theo tên cửa hàng..."
              className="sm:w-64"
              value={text}
              onValueChange={setText}
            />
            <Select
              aria-label="Trạng thái"
              className="sm:w-52"
              value={query.status ?? ALL}
              options={[
                { value: ALL, label: 'Tất cả trạng thái' },
                ...PARTNER_STATUS_KEYS.map((value) => ({ value, label: PARTNER_STATUSES[value].label })),
              ]}
              onValueChange={(value) => {
                show({ status: value === ALL ? undefined : (value as PartnerStatus) });
              }}
            />
          </FilterBar>
        </div>
      }
    >
      <DataTable
        columns={columns}
        data={queue.rows}
        rowKey={({ id }) => id}
        isLoading={isLoading}
        emptyText="Chưa có hồ sơ đối tác nào."
        pagination={{ page: query.page, total: queue.count, totalPages }}
        onPageChange={(next) => {
          show({ page: next });
        }}
        storageKey="admin-partners"
        labels={{ tableRegion: 'Danh sách đối tác', recordCount: (count) => `${count} đối tác` }}
      />
    </ListPage>
  );
};
