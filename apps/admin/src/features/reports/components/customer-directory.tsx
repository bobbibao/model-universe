import { Button, DataTable, formatDate, type IDataTableColumn, Money, SearchBox } from '@mu/ui';
import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { downloadCsv } from '../../../lib/utils/csv';
import { slicePage } from '../../../lib/utils/page-slice';
import { tierText } from '../../pricing/utils/price';
import {
  type Customer,
  customersBySegment,
  type CustomerStatistics,
  findCustomers,
  isSegment,
  SEGMENTS,
} from '../utils/statistics';
import { customerRows } from '../utils/statistics-file';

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

/** Every account, by group or by what somebody typed, and the same rows as a file. */
export const CustomerDirectory = ({ report }: { readonly report: CustomerStatistics }) => {
  const [search, setSearch] = useSearchParams();
  const asked = search.get('group');
  const segment = isSegment(asked) ? asked : null;
  const [words, setWords] = useState('');
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState<Sort>();
  const found = findCustomers(report.customers, { segment, words });
  const { items: visible, pagination } = slicePage(sorted(found, sort), page, PER_PAGE);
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
        data={visible}
        rowKey={({ userId }) => userId}
        emptyText="Không có khách nào."
        sort={sort}
        onSortChange={(next) => {
          setSort(next);
          setPage(1);
        }}
        pagination={pagination}
        onPageChange={setPage}
        labels={{ tableRegion: 'Danh sách khách hàng', recordCount: (count) => `${count} khách` }}
      />
    </section>
  );
};
