import { DataTable, type IDataTableColumn, LineChartCard, Money, StatCard } from '@mu/ui';
import { KIND_LABELS, shareText, totalsOf, type WheelStatistics } from '../utils/wheel';

type PrizeWins = WheelStatistics['prizes'][number];

const countText = (count: number): string => count.toLocaleString('vi-VN');
const dayText = (day: string): string => day.slice('YYYY-'.length).split('-').reverse().join('/');

const columnsOf = (spins: number): readonly IDataTableColumn<PrizeWins>[] => [
  {
    key: 'label',
    header: 'Giải đã trúng',
    isEssential: true,
    className: 'min-w-44',
    render: ({ label, kind }) => (
      <>
        <span className="font-medium">{label}</span>
        <span className="block text-xs text-muted dark:text-bodydark">{KIND_LABELS[kind]}</span>
      </>
    ),
  },
  {
    key: 'wins',
    header: 'Lượt trúng',
    isEssential: true,
    className: 'whitespace-nowrap tabular-nums',
    render: ({ wins }) => `${countText(wins)} (${shareText(wins / spins)})`,
  },
  {
    key: 'points',
    header: 'Điểm đã tặng',
    className: 'tabular-nums',
    render: ({ kind, points }) => (kind === 'points' ? countText(points) : '—'),
  },
  {
    key: 'vouchers',
    header: 'Mã đã dùng',
    className: 'whitespace-nowrap tabular-nums',
    render: ({ vouchers, usedVouchers }) =>
      vouchers > 0 ? `${countText(usedVouchers)}/${countText(vouchers)} (${shareText(usedVouchers / vouchers)})` : '—',
  },
  {
    key: 'discountVnd',
    header: 'Tiền đã giảm',
    render: ({ vouchers, discountVnd }) => (vouchers > 0 ? <Money amountVnd={discountVnd} size="sm" /> : '—'),
  },
  {
    key: 'revenueVnd',
    header: 'Giá trị đơn dùng mã',
    render: ({ vouchers, revenueVnd }) => (vouchers > 0 ? <Money amountVnd={revenueVnd} size="sm" /> : '—'),
  },
];

/** What the wheel gave in the period, and what came of its vouchers. */
export const StatisticsTab = ({ statistics }: { readonly statistics: WheelStatistics }) => {
  const { players, prizes, days } = statistics;
  const { spins, points, vouchers, usedVouchers, discountVnd, revenueVnd } = totalsOf(statistics);
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <StatCard label="Lượt quay" value={countText(spins)} detail={`${countText(players)} khách tham gia`} />
        <StatCard label="Điểm đã tặng" value={countText(points)} />
        <StatCard
          label="Tiền đã giảm"
          amountVnd={discountVnd}
          detail={`${countText(usedVouchers)}/${countText(vouchers)} mã đã dùng`}
        />
        <StatCard label="Giá trị đơn dùng mã" amountVnd={revenueVnd} detail="Không tính đơn đã hủy" />
      </div>
      <LineChartCard
        title="Lượt quay theo ngày"
        categories={days.map(({ day }) => dayText(day))}
        seriesName="Lượt quay"
        values={days.map((day) => day.spins)}
        formatValue={countText}
        height={260}
      />
      <DataTable
        columns={columnsOf(spins)}
        data={[...prizes]}
        rowKey={({ label, kind }) => `${kind} ${label}`}
        emptyText="Chưa có lượt quay nào trong thời gian này."
        storageKey="admin-wheel-statistics"
        labels={{ tableRegion: 'Kết quả theo giải', recordCount: (count) => `${count} giải` }}
      />
    </div>
  );
};
