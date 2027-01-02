import { Button, DataTable, type IDataTableColumn, Money, StatusBadge } from '@mu/ui';
import { Link } from 'react-router';
import { percentText } from '../../../lib/utils/percent';
import { dayText } from '../../reports/utils/report';
import { type ProfitWeek, stateOf, weekPath } from '../utils/capital';

const amount = (amountVnd: number | null | undefined) =>
  amountVnd === null || amountVnd === undefined ? '—' : <Money amountVnd={amountVnd} size="sm" />;

const COLUMNS: readonly IDataTableColumn<ProfitWeek>[] = [
  {
    key: 'weekStart',
    header: 'Tuần',
    isEssential: true,
    className: 'whitespace-nowrap',
    render: ({ weekStart, weekEnd }) => (
      <Link to={weekPath(weekStart)} className="font-medium hover:underline">
        {dayText(weekStart)} đến {dayText(weekEnd)}
      </Link>
    ),
  },
  {
    key: 'state',
    header: 'Trạng thái',
    isEssential: true,
    render: (week) => {
      const { look, label } = stateOf(week);
      return <StatusBadge status={look} label={label} />;
    },
  },
  {
    ...{ key: 'netProfitVnd', header: 'Lợi nhuận đã chốt', isEssential: true, className: 'whitespace-nowrap' },
    render: ({ result }) => amount(result?.netProfitVnd),
  },
  {
    ...{ key: 'eligibleVnd', header: 'Được chia', className: 'whitespace-nowrap' },
    render: ({ eligibleVnd, allocation }) => amount(allocation?.eligibleVnd ?? eligibleVnd),
  },
  {
    ...{ key: 'reinvestVnd', header: 'Giữ lại', className: 'whitespace-nowrap' },
    render: ({ allocation }) => (
      <>
        {amount(allocation?.reinvestVnd)}
        {allocation ? (
          <span className="block text-xs text-muted dark:text-bodydark">{percentText(allocation.reinvestBps)}</span>
        ) : null}
      </>
    ),
  },
  {
    ...{ key: 'withdrawVnd', header: 'Chia cho chủ', className: 'whitespace-nowrap' },
    render: ({ allocation }) => amount(allocation?.withdrawVnd),
  },
  {
    ...{ key: 'pendingVnd', header: 'Chờ trả', className: 'whitespace-nowrap' },
    render: ({ allocation }) => amount(allocation?.pendingVnd),
  },
  {
    key: 'actions',
    header: <span className="sr-only">Thao tác</span>,
    render: ({ weekStart }) => (
      <Button asChild size="sm" variant="ghost">
        <Link to={weekPath(weekStart)} aria-label={`Mở tuần ${dayText(weekStart)}`}>
          Mở
        </Link>
      </Button>
    ),
  },
];

interface IWeeksTabProps {
  readonly weeks: readonly ProfitWeek[];
  readonly isLoading: boolean;
}

/** What each week earned and where it went. A week that began before the period is listed too, because it may still wait. */
export const WeeksTab = ({ weeks, isLoading }: IWeeksTabProps) => (
  <div className="space-y-3">
    <p className="text-sm text-muted dark:text-bodydark">
      Tuần tính từ thứ Hai đến Chủ nhật. Tuần vắt qua hai kỳ có mặt ở cả hai, còn lợi nhuận của tuần tính vào kỳ có ngày
      thứ Hai.
    </p>
    <DataTable
      columns={COLUMNS}
      data={weeks}
      rowKey={({ weekStart }) => weekStart}
      isRowLink
      isLoading={isLoading}
      emptyText="Không có tuần nào trong kỳ."
      storageKey="admin-profit-weeks"
      labels={{ tableRegion: 'Lợi nhuận từng tuần', recordCount: (count) => `${count} tuần` }}
    />
  </div>
);
