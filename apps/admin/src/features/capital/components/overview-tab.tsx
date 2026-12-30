import {
  Button,
  DataTable,
  FormPageSection,
  type IDataTableColumn,
  Money,
  Select,
  StatCard,
  formatDateTime,
} from '@mu/ui';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { Alert } from '../../../components/feedback/alert';
import type { IPeriod } from '../../../lib/dates/period';
import { downloadCsv } from '../../../lib/utils/csv';
import type { CostGroup } from '../../finance/utils/cost';
import { type BusinessReport, dayText, gapsOf, stepsToProfit } from '../../reports/utils/report';
import type { CapitalPeriod, CapitalSummary } from '../utils/capital';
import { type ICapitalQuery, type PeriodUnit, capitalSearch } from '../utils/capital-query';
import { summaryRows } from '../utils/summary-file';

const UNIT_LABELS: Readonly<Record<PeriodUnit, string>> = { week: 'Theo tuần', month: 'Theo tháng' };

const spendingPath = ({ from, to }: IPeriod, group?: CostGroup): string =>
  `/finance?${new URLSearchParams({ from, to, ...(group && { group }) })}`;
const capitalPath = ({ from, to }: IPeriod, tab: 'book' | 'weeks', kind?: NonNullable<ICapitalQuery['kind']>): string =>
  `/finance/capital?${new URLSearchParams(capitalSearch({ from, to, tab, kind, unit: 'week', page: 1 }))}`;

interface ICard {
  readonly label: string;
  readonly amountVnd: number | null;
  readonly detail?: string | undefined;
  /** The entries the amount is made of. */
  readonly to?: string;
}

const Cards = ({ title, cards }: { readonly title: string; readonly cards: readonly ICard[] }) => (
  <section aria-label={title} className="space-y-2">
    <h2 className="text-sm font-semibold">{title}</h2>
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {cards.map(({ label, amountVnd, detail, to }) => (
        <StatCard
          key={label}
          label={label}
          {...(amountVnd === null ? { value: '—' } : { amountVnd })}
          detail={detail}
          action={
            to ? (
              <Link to={to} aria-label={`Xem các khoản của ${label}`} className="text-xs font-medium underline">
                Xem
              </Link>
            ) : undefined
          }
        />
      ))}
    </div>
  </section>
);

const Totals = ({ total, stock }: Pick<CapitalSummary, 'total' | 'stock'>) => (
  <>
    <Cards
      title="Vốn của bạn"
      cards={[
        {
          ...{ label: 'Vốn góp ròng', amountVnd: total.closingCapitalVnd, to: capitalPath(total, 'book') },
          detail: 'Đã góp trừ đã rút, đến cuối kỳ',
        },
        { label: 'Góp thêm trong kỳ', amountVnd: total.addedVnd, to: capitalPath(total, 'book', 'ADD') },
        { label: 'Rút vốn trong kỳ', amountVnd: total.withdrawnVnd, to: capitalPath(total, 'book', 'WITHDRAW') },
        {
          ...{ label: 'Vốn kinh doanh', amountVnd: total.businessCapitalVnd },
          detail: 'Vốn góp ròng cộng lợi nhuận giữ lại',
        },
      ]}
    />
    <Cards
      title="Tiền đã chi trong kỳ"
      cards={[
        {
          ...{ label: 'Tổng đã chi', amountVnd: total.spentVnd, to: spendingPath(total) },
          detail: 'Không gồm rút vốn và rút lợi nhuận',
        },
        {
          ...{ label: 'Nhập hàng', amountVnd: total.purchaseVnd, to: spendingPath(total, 'PURCHASE') },
          detail: 'Vào giá vốn khi bán, không trừ lợi nhuận lúc trả tiền',
        },
        { label: 'Vận hành', amountVnd: total.operatingVnd, to: spendingPath(total, 'OPERATING') },
        {
          ...{ label: 'Đầu tư và khác', amountVnd: total.investmentOtherVnd },
          to: spendingPath(total, 'INVESTMENT_OTHER'),
        },
      ]}
    />
    <Cards
      title="Lợi nhuận đã chốt"
      cards={[
        {
          ...{ label: 'Lợi nhuận trong kỳ', amountVnd: total.netProfitVnd, to: capitalPath(total, 'weeks') },
          detail: total.missingWeeks > 0 ? `Còn ${total.missingWeeks} tuần chưa chốt` : 'Các tuần bắt đầu trong kỳ',
        },
        { label: 'Lợi nhuận lũy kế', amountVnd: total.cumulativeProfitVnd, detail: 'Đã bù các tuần lỗ' },
        { label: 'Giữ lại kinh doanh', amountVnd: total.reinvestedVnd, detail: 'Từ các tuần trong kỳ' },
        {
          ...{ label: 'Chờ trả cho bạn', amountVnd: total.pendingVnd },
          detail: 'Phần đã chia nhưng chưa rút, đến cuối kỳ',
        },
        { label: 'Đã trả cho bạn trong kỳ', amountVnd: total.paidVnd },
        {
          ...{ label: 'Chưa chia', amountVnd: total.unallocatedVnd },
          detail: total.unallocatedVnd < 0 ? 'Khoản lỗ phải bù trước khi chia' : undefined,
        },
        {
          ...{ label: 'Hàng tồn hiện tại', amountVnd: stock.valueVnd },
          detail: `${stock.units} chiếc lúc ${formatDateTime(stock.asOf)}${stock.uncostedUnits > 0 ? `, ${stock.uncostedUnits} chiếc thiếu giá vốn` : ''}`,
        },
      ]}
    />
  </>
);

const Revenue = ({ report }: { readonly report: BusinessReport }) => {
  const gaps = gapsOf(report.current);
  return (
    <FormPageSection
      title="Doanh thu và lợi nhuận theo sổ"
      description="Theo đơn đã giao trong kỳ. Số này là gợi ý để chốt từng tuần, vốn góp không nằm trong doanh thu."
    >
      <dl className="divide-y divide-ivory-line text-sm dark:divide-strokedark">
        {stepsToProfit(report.current).map(({ label, amountVnd, isTotal }) => (
          <div key={label} className={`flex justify-between gap-4 py-2 ${isTotal ? 'font-semibold' : ''}`}>
            <dt>{label}</dt>
            <dd className="shrink-0 text-right">
              {amountVnd === null ? 'Chưa đủ dữ liệu' : <Money amountVnd={amountVnd} size="sm" />}
            </dd>
          </div>
        ))}
      </dl>
      {gaps.length > 0 ? (
        <Alert tone="warning">
          Còn điểm cần đối chiếu: {gaps.join(' · ')}.{' '}
          <Link to={`/finance?tab=orders&from=${report.from}&to=${report.to}`} className="underline">
            Đối soát đơn hàng
          </Link>
        </Alert>
      ) : null}
    </FormPageSection>
  );
};

const amountColumn = (
  key: keyof CapitalPeriod,
  header: string,
  pathOf?: (period: CapitalPeriod) => string,
  isEssential = false,
): IDataTableColumn<CapitalPeriod> => ({
  ...{ key, header, isEssential, className: 'whitespace-nowrap' },
  render: (period) => {
    const amountVnd = period[key];
    if (typeof amountVnd !== 'number') return '—';
    const money: ReactNode = <Money amountVnd={amountVnd} size="sm" />;
    return pathOf ? (
      <Link to={pathOf(period)} className="hover:underline">
        {money}
      </Link>
    ) : (
      money
    );
  },
});

const COLUMNS: readonly IDataTableColumn<CapitalPeriod>[] = [
  {
    key: 'from',
    header: 'Kỳ',
    isEssential: true,
    className: 'whitespace-nowrap',
    render: ({ from, to, missingWeeks }) => (
      <>
        {dayText(from)} đến {dayText(to)}
        {missingWeeks > 0 ? <span className="block text-xs text-danger">{missingWeeks} tuần chưa chốt</span> : null}
      </>
    ),
  },
  amountColumn('openingCapitalVnd', 'Vốn góp đầu kỳ'),
  amountColumn('addedVnd', 'Góp thêm', (period) => capitalPath(period, 'book', 'ADD')),
  amountColumn('withdrawnVnd', 'Rút vốn', (period) => capitalPath(period, 'book', 'WITHDRAW')),
  amountColumn('closingCapitalVnd', 'Vốn góp cuối kỳ', undefined, true),
  amountColumn('purchaseVnd', 'Nhập hàng', (period) => spendingPath(period, 'PURCHASE')),
  amountColumn('operatingVnd', 'Vận hành', (period) => spendingPath(period, 'OPERATING')),
  amountColumn('investmentOtherVnd', 'Đầu tư, khác', (period) => spendingPath(period, 'INVESTMENT_OTHER')),
  amountColumn('spentVnd', 'Tổng đã chi', (period) => spendingPath(period), true),
  amountColumn('netProfitVnd', 'Lợi nhuận', (period) => capitalPath(period, 'weeks'), true),
  amountColumn('reinvestedVnd', 'Giữ lại'),
  amountColumn('distributedVnd', 'Chia cho chủ'),
  amountColumn('paidVnd', 'Đã trả chủ'),
  amountColumn('businessCapitalVnd', 'Vốn kinh doanh'),
];

interface IOverviewTabProps {
  readonly summary: CapitalSummary;
  readonly report: BusinessReport;
  readonly isLoading: boolean;
  readonly onUnitChange: (unit: PeriodUnit) => void;
}

/** Capital, spending, revenue and profit side by side. They never mix; every amount is the server's. */
export const OverviewTab = ({ summary, report, isLoading, onUnitChange }: IOverviewTabProps) => (
  <div className="space-y-5">
    <Totals total={summary.total} stock={summary.stock} />
    <Revenue report={report} />
    <DataTable
      columns={COLUMNS}
      data={summary.periods}
      rowKey={({ from }) => from}
      isLoading={isLoading}
      emptyText="Chưa có số liệu trong kỳ."
      storageKey="admin-capital-periods"
      labels={{ tableRegion: 'Vốn, chi và lợi nhuận từng kỳ', recordCount: (count) => `${count} kỳ` }}
      actions={
        <span className="flex flex-wrap gap-2">
          <Select
            aria-label="Chia bảng theo"
            className="w-36"
            value={summary.groupBy}
            options={(Object.keys(UNIT_LABELS) as PeriodUnit[]).map((value) => ({ value, label: UNIT_LABELS[value] }))}
            onValueChange={(unit) => {
              onUnitChange(unit === 'month' ? 'month' : 'week');
            }}
          />
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              downloadCsv(`von-va-loi-nhuan_${summary.total.from}_${summary.total.to}.csv`, summaryRows(summary));
            }}
          >
            Tải bảng (CSV)
          </Button>
        </span>
      }
    />
  </div>
);
