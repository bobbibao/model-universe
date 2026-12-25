import {
  Button,
  DataTable,
  formatDate,
  FormPageSection,
  type IDataTableColumn,
  Money,
  SearchBox,
  StatCard,
} from '@mu/ui';
import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { downloadCsv } from '../../../lib/utils/csv';
import { tierText } from '../../pricing/utils/price';
import { dayText } from '../utils/report';
import {
  type Customer,
  customersBySegment,
  type CustomerStatistics,
  findCustomers,
  isSegment,
  percentText,
  SEGMENTS,
  shareOf,
} from '../utils/statistics';
import { customerRows } from '../utils/statistics-file';
import { SliceList } from './statistics-parts';

const PER_PAGE = 20;

const COLUMNS: readonly IDataTableColumn<Customer>[] = [
  {
    key: 'name',
    header: 'Khách',
    isEssential: true,
    className: 'min-w-56',
    render: ({ name, email, phone }) => (
      <>
        <span className="font-medium">{name}</span>
        <span className="block text-xs text-muted dark:text-bodydark">{phone ?? email}</span>
      </>
    ),
  },
  { key: 'segment', header: 'Phân nhóm', render: ({ segment }) => SEGMENTS[segment].label },
  { key: 'tier', header: 'Hạng', render: ({ tier }) => tierText(tier) },
  { key: 'orders', header: 'Đơn', isSortable: true },
  {
    ...{ key: 'spentVnd', header: 'Đã chi', isSortable: true },
    render: ({ spentVnd }) => <Money amountVnd={spentVnd} size="sm" />,
  },
  {
    ...{ key: 'lastOrderAt', header: 'Đơn gần nhất', isSortable: true, className: 'whitespace-nowrap' },
    render: ({ lastOrderAt }) => (lastOrderAt ? formatDate(lastOrderAt) : '—'),
  },
  { key: 'pointsAvailable', header: 'Điểm', isSortable: true },
  { key: 'productViews', header: 'Lượt xem trong kỳ', isSortable: true },
  { key: 'interests', header: 'Quan tâm', className: 'min-w-48', render: ({ interests }) => interests.join(', ') },
];

type Sort = NonNullable<Parameters<typeof DataTable<Customer>>[0]['sort']>;

const sorted = (customers: readonly Customer[], sort: Sort | undefined): readonly Customer[] => {
  if (!sort) return customers;
  const sign = sort.direction === 'asc' ? 1 : -1;
  const valueOf = (customer: Customer) => customer[sort.key as 'spentVnd' | 'lastOrderAt'] ?? '';
  return customers.toSorted((one, other) => {
    const [first, second] = [valueOf(one), valueOf(other)];
    if (first === second) return 0;
    return first < second ? -sign : sign;
  });
};

const Directory = ({ report }: { readonly report: CustomerStatistics }) => {
  const [search, setSearch] = useSearchParams();
  const asked = search.get('group');
  const segment = isSegment(asked) ? asked : null;
  const [words, setWords] = useState('');
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState<Sort>();
  const found = findCustomers(report.customers, { segment, words });
  const show = (change: () => void) => () => {
    change();
    setPage(1);
  };
  const choices = [
    { segment: null, label: 'Tất cả', hint: 'Mọi tài khoản khách', count: report.customers.length },
    ...customersBySegment(report.customers),
  ];
  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">Danh sách khách hàng</h2>
        <Button
          size="sm"
          variant="secondary"
          disabled={found.length === 0}
          onClick={() => {
            downloadCsv(
              `khach-hang_${segment ?? 'tat-ca'}_${report.from}_${report.to}.csv`,
              customerRows(report, found),
            );
          }}
        >
          Tải {found.length} khách (CSV)
        </Button>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="group" aria-label="Lọc theo nhóm khách" className="flex flex-wrap gap-1.5">
          {choices.map((choice) => (
            <Button
              key={choice.label}
              size="sm"
              variant={choice.segment === segment ? 'primary' : 'secondary'}
              aria-pressed={choice.segment === segment}
              title={choice.hint}
              onClick={show(() => {
                setSearch(
                  (current) => {
                    if (choice.segment === null) current.delete('group');
                    else current.set('group', choice.segment);
                    return current;
                  },
                  { preventScrollReset: true },
                );
              })}
            >
              {choice.label} ({choice.count})
            </Button>
          ))}
        </div>
        <SearchBox
          className="w-full sm:w-72"
          aria-label="Tìm khách"
          placeholder="Tên, email, điện thoại hoặc tỉnh thành"
          onSearchSubmit={(next) => {
            show(() => {
              setWords(next);
            })();
          }}
          onClear={show(() => {
            setWords('');
          })}
        />
      </div>
      <DataTable
        columns={COLUMNS}
        data={sorted(found, sort).slice((page - 1) * PER_PAGE, page * PER_PAGE)}
        rowKey={({ userId }) => userId}
        emptyText="Không có khách nào."
        sort={sort}
        onSortChange={setSort}
        pagination={{ page, total: found.length, totalPages: Math.max(1, Math.ceil(found.length / PER_PAGE)) }}
        onPageChange={setPage}
        labels={{ tableRegion: 'Danh sách khách hàng', recordCount: (count) => `${count} khách` }}
      />
    </section>
  );
};

const Cohorts = ({ cohorts }: Pick<CustomerStatistics, 'cohorts'>) => (
  <DataTable
    title="Khách theo tháng tạo tài khoản"
    columns={[
      { key: 'month', header: 'Tháng', isEssential: true, render: ({ month }) => dayText(month) },
      { key: 'accounts', header: 'Tài khoản' },
      {
        ...{ key: 'buyers', header: 'Đã mua' },
        render: ({ buyers, accounts }) => `${buyers} (${percentText(shareOf(buyers, accounts))})`,
      },
      {
        ...{ key: 'repeatBuyers', header: 'Mua lại' },
        render: ({ repeatBuyers, buyers }) => `${repeatBuyers} (${percentText(shareOf(repeatBuyers, buyers))})`,
      },
      {
        ...{ key: 'spentVnd', header: 'Đã chi' },
        render: ({ spentVnd }) => <Money amountVnd={spentVnd} size="sm" />,
      },
    ]}
    data={cohorts}
    rowKey={({ month }) => month}
    emptyText="Chưa có tài khoản nào."
    labels={{ tableRegion: 'Khách theo tháng tạo tài khoản', recordCount: (count) => `${count} tháng` }}
  />
);

const Abandoned = ({ checkouts }: Pick<CustomerStatistics, 'checkouts'>) => (
  <FormPageSection
    title="Thanh toán bỏ dở"
    description={`${checkouts.started} khách vào thanh toán, ${checkouts.completed} khách hoàn tất`}
    className="p-4 sm:p-5"
  >
    {checkouts.abandoned.length === 0 ? <p className="text-sm">Không có khách nào bỏ dở.</p> : null}
    <ul className="divide-y divide-ivory-line text-sm dark:divide-strokedark">
      {checkouts.abandoned.map(({ userId, name, items, totalVnd, createdAt }) => (
        <li key={userId} className="flex justify-between gap-4 py-1.5">
          <span className="min-w-0 wrap-anywhere">
            {name}
            <span className="block text-xs text-muted dark:text-bodydark">{items.join(', ')}</span>
          </span>
          <span className="shrink-0 text-right">
            <Money amountVnd={totalVnd} size="sm" /> · {formatDate(createdAt)}
          </span>
        </li>
      ))}
    </ul>
  </FormPageSection>
);

/** Who buys, who may leave and who only looks, until the last day of the period. */
export const CustomersTab = ({ report }: { readonly report: CustomerStatistics }) => {
  const { customers, points, provinces } = report;
  const buyers = customers.filter(({ orders }) => orders > 0);
  const repeatBuyers = buyers.filter(({ orders }) => orders > 1).length;
  const spentVnd = buyers.reduce((sum, customer) => sum + customer.spentVnd, 0);
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Tài khoản khách" value={customers.length} tone="lead" detail="Đến ngày cuối của kỳ" />
        <StatCard
          label="Đã từng mua"
          value={buyers.length}
          detail={`${percentText(shareOf(buyers.length, customers.length))} số tài khoản`}
        />
        <StatCard
          label="Mua từ 2 đơn"
          value={repeatBuyers}
          detail={`${percentText(shareOf(repeatBuyers, buyers.length))} số khách đã mua`}
        />
        <StatCard
          label="Mỗi khách đã chi"
          {...(buyers.length === 0 ? { value: '—' } : { amountVnd: Math.round(spentVnd / buyers.length) })}
          detail={`Trong kỳ: tích ${points.earned} điểm, dùng ${points.used} điểm`}
        />
      </div>
      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-2">
        <SliceList
          title="Nhóm khách"
          description="Tiền là tổng đã chi từ trước đến nay"
          slices={customersBySegment(customers).filter(({ count }) => count > 0)}
          unit="khách"
        />
        <SliceList
          title="Đơn theo tỉnh thành"
          slices={provinces.map(({ name, orders, netSalesVnd }) => ({
            ...{ label: name ?? 'Nhận trực tiếp', count: orders, amountVnd: netSalesVnd },
          }))}
          unit="đơn"
        />
        <Abandoned checkouts={report.checkouts} />
        <Cohorts cohorts={report.cohorts} />
      </div>
      <Directory report={report} />
    </div>
  );
};
