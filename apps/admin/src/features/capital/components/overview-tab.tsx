import { Button, DataTable, FormPageSection, type IDataTableColumn, Money, Select, formatDateTime } from '@mu/ui';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import type { Policy } from '../../policies/utils/policy';
import { ProfitStatement } from '../../reports/components/profit-statement';
import { StockCostMethod } from './stock-cost-method';
import type { IPeriod } from '../../../lib/dates/period';
import { downloadCsv } from '../../../lib/utils/csv';
import type { CostGroup } from '../../finance/utils/cost';
import { type BusinessReport, dayText } from '../../reports/utils/report';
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
    <dl className="grid gap-x-6 rounded-xl border border-ivory-line bg-white px-4 sm:grid-cols-2 xl:grid-cols-4 dark:border-strokedark dark:bg-boxdark">
      {cards.map(({ label, amountVnd, detail, to }) => (
        <div
          key={label}
          className="border-b border-ivory-line py-4 last:border-0 sm:[&:nth-last-child(-n+2)]:border-0 xl:[&:nth-last-child(-n+4)]:border-0 dark:border-strokedark"
        >
          <dt className="flex items-center justify-between gap-2 text-sm">
            {label}
            {to ? (
              <Link to={to} aria-label={`Xem các khoản của ${label}`} className="text-xs font-medium underline">
                Xem
              </Link>
            ) : null}
          </dt>
          <dd className="mt-1 font-semibold">
            {amountVnd === null ? (
              '—'
            ) : (
              <Money amountVnd={amountVnd} size="lg" tone={amountVnd < 0 ? 'danger' : 'default'} />
            )}
          </dd>
          {detail ? <dd className="mt-1 text-xs text-muted dark:text-bodydark">{detail}</dd> : null}
        </div>
      ))}
    </dl>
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
  amountColumn('netProfitVnd', 'Lợi nhuận đã chốt', (period) => capitalPath(period, 'weeks'), true),
  amountColumn('reinvestedVnd', 'Giữ lại'),
  amountColumn('distributedVnd', 'Chia cho chủ'),
  amountColumn('paidVnd', 'Đã trả chủ'),
  amountColumn('businessCapitalVnd', 'Vốn kinh doanh'),
];

const RevenueShares = ({ report: { current } }: { readonly report: BusinessReport }) => {
  const { netRevenueVnd, cogsVnd, expenseVnd, profitVnd } = current;
  if (netRevenueVnd <= 0 || cogsVnd === null || profitVnd === null || Math.min(cogsVnd, expenseVnd, profitVnd) < 0)
    return null;
  const parts = [
    { label: 'Giá vốn', amount: cogsVnd, color: 'bg-navy-800 dark:bg-sky-300' },
    { label: 'Chi phí', amount: expenseVnd, color: 'bg-amber-500' },
    { label: 'Lợi nhuận', amount: profitVnd, color: 'bg-emerald-600 dark:bg-emerald-400' },
  ];
  return (
    <figure className="space-y-2">
      <figcaption className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-semibold text-sm">Cơ cấu doanh thu thuần</span>
        <span className="flex flex-wrap gap-3">
          {parts.map(({ label, amount, color }) => (
            <span key={label} className="flex items-center gap-1.5">
              <span className={`size-2 rounded-full ${color}`} />
              {label} {(amount / netRevenueVnd).toLocaleString('vi-VN', { style: 'percent', maximumFractionDigits: 1 })}
            </span>
          ))}
        </span>
      </figcaption>
      <div aria-hidden className="flex h-2.5 overflow-hidden rounded-full">
        {parts.map(({ label, amount, color }) => (
          <span key={label} className={color} style={{ flex: amount }} />
        ))}
      </div>
    </figure>
  );
};

interface IOverviewTabProps {
  readonly summary: CapitalSummary;
  readonly report: BusinessReport;
  readonly stockPolicy: Policy | undefined;
  readonly isLoading: boolean;
  readonly onUnitChange: (unit: PeriodUnit) => void;
}

const CashFlow = ({ summary: { total }, report: { current } }: Pick<IOverviewTabProps, 'summary' | 'report'>) => {
  const entries = [
    { label: 'Tiền thu ròng từ khách', amount: current.verifiedCashNetVnd },
    { label: 'Vốn ban đầu và góp thêm', amount: total.initialCapitalVnd + total.addedVnd },
    { label: 'Chi theo sổ, gồm nhập hàng', amount: -total.spentVnd },
    { label: 'Rút vốn và lợi nhuận', amount: -total.withdrawnVnd - total.paidVnd },
  ];
  const changeVnd = entries.reduce((sum, { amount }) => sum + amount, 0);
  return (
    <FormPageSection title="Thu chi trong kỳ">
      <dl className="space-y-2 text-sm">
        {entries.map(({ label, amount }) => (
          <div className="flex flex-wrap items-baseline justify-between gap-x-2" key={label}>
            <dt>{label}</dt>
            <dd className="ml-auto">
              <Money amountVnd={amount} showSign />
            </dd>
          </div>
        ))}
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-t border-ivory-line pt-2 font-semibold dark:border-strokedark">
          <dt>Chênh lệch thu chi</dt>
          <dd className="ml-auto">
            <Money amountVnd={changeVnd} size="lg" showSign />
          </dd>
        </div>
      </dl>
      <p className="text-xs leading-relaxed text-muted dark:text-bodydark">
        Tiền thu gồm cả cọc, đã trừ tiền hoàn. Chênh lệch chỉ tính các khoản trong kỳ, chưa cộng số dư đầu kỳ.
      </p>
    </FormPageSection>
  );
};

export const OverviewTab = ({ summary, report, stockPolicy, isLoading, onUnitChange }: IOverviewTabProps) => (
  <div className="space-y-5">
    <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
      <ProfitStatement report={report} />
      <div className="grid gap-4">
        <CashFlow summary={summary} report={report} />
        <StockCostMethod key={stockPolicy?.version ?? 0} policy={stockPolicy} />
      </div>
    </div>
    <RevenueShares report={report} />
    <Totals total={summary.total} stock={summary.stock} />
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
