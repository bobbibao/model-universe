import { formatCompactVnd, Icon, type IconName, LineChartCard, Money, Select } from '@mu/ui';
import { type ReactNode, useState } from 'react';
import { Figure } from './figure';
import { type BusinessReport, changePercent, countText, dayText } from '../utils/report';

const percentOf = (value: number): string => value.toLocaleString('vi-VN', { maximumFractionDigits: 1 });

const deltaText = (now: number | null, before: number | null): string | null => {
  const delta = changePercent(now, before);
  if (delta === null) return null;
  return `${delta > 0 ? '+' : ''}${percentOf(delta)}% so với kỳ trước`;
};

const MEASURES = {
  netRevenueVnd: 'Doanh thu thuần',
  profitVnd: 'Lợi nhuận',
  verifiedCashNetVnd: 'Tiền thu ròng',
  expenseVnd: 'Chi phí',
} as const;
type Measure = keyof typeof MEASURES;

const Trend = ({ report: { series, granularity } }: { readonly report: BusinessReport }) => {
  const [measure, setMeasure] = useState<Measure>('netRevenueVnd');
  const unit = granularity === 'day' ? 'ngày' : 'tháng';
  return (
    <LineChartCard
      look="mist"
      className="rounded-none bg-transparent p-0 sm:p-0"
      title={`${MEASURES[measure]} theo ${unit}`}
      subtitle={measure === 'profitVnd' ? 'Kỳ chưa đủ dữ liệu đối soát được để trống.' : undefined}
      headerAction={
        <Select
          aria-label="Chỉ số của biểu đồ"
          className="w-44 rounded-full border-mist-line bg-mist-bright px-4 dark:border-mist-line dark:bg-mist-bright"
          value={measure}
          options={(Object.keys(MEASURES) as Measure[]).map((value) => ({ value, label: MEASURES[value] }))}
          onValueChange={(next) => {
            setMeasure(next as Measure);
          }}
        />
      }
      categories={series.map(({ date }) =>
        granularity === 'day' ? dayText(date).slice(0, 'DD/MM'.length) : dayText(date).slice('DD/'.length),
      )}
      seriesName={MEASURES[measure]}
      values={series.map((point) => point[measure])}
      formatValue={(value) => formatCompactVnd(value)}
      height={300}
      emptyLabel="Chưa có số liệu trong kỳ"
    />
  );
};

interface ICellProps {
  readonly label: string;
  readonly value: ReactNode;
  readonly detail: ReactNode;
  readonly iconName?: IconName;
}

const Cell = ({ label, value, detail, iconName }: ICellProps) => (
  <div className="min-w-0">
    <dt className="flex items-center gap-2 text-sm font-medium text-mist-muted">
      {iconName ? <Icon name={iconName} size={18} className="text-mist-ink" /> : null}
      {label}
    </dt>
    <dd className="mt-1.5 text-2xl font-semibold tracking-[-0.03em] text-mist-ink tabular-nums">
      <Figure>{value}</Figure>
    </dd>
    <dd className="mt-1 text-xs text-mist-muted">
      <Figure skeletonClassName="w-1/2">{detail}</Figure>
    </dd>
  </div>
);

const VALUE_CLASS = 'text-2xl font-semibold tracking-[-0.03em] text-mist-ink dark:text-mist-ink';

const marginOf = ({ profitVnd, marginPercent }: BusinessReport['current']): ReactNode => {
  if (marginPercent !== null) {
    const tone = marginPercent < 0 ? 'bg-rose-200 text-rose-950' : 'bg-mist-good text-mist-good-ink';
    return (
      <span className={`inline-flex rounded-full px-2.5 py-0.5 font-medium ${tone}`}>
        Biên {percentOf(marginPercent)}%
      </span>
    );
  }
  return profitVnd === null ? 'Chưa đủ hồ sơ đối soát' : 'Chưa có doanh thu dương';
};

/** What the shop earned in the period, its course by day, and what stands behind it. */
export const HeadlineFigures = ({ report }: { readonly report: BusinessReport }) => {
  const { current, previous, stock } = report;
  return (
    <div className="flex h-full flex-col gap-4">
      <div className="@container flex-1 rounded-mist bg-mist-card p-5 sm:p-6">
        <section aria-label="Tổng quan nhanh">
          <dl className="grid gap-x-6 gap-y-5 @2xl:grid-cols-[minmax(0,1fr)_auto] @2xl:items-center @5xl:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
            <div className="min-w-0">
              <dt className="text-base font-medium text-mist-muted">Doanh thu thuần</dt>
              <dd className="mt-2 text-mist-ink">
                <Figure skeletonClassName="w-4/5">
                  <Money
                    amountVnd={current.netRevenueVnd}
                    className="leading-none font-semibold tracking-[-0.045em] text-mist-ink max-sm:text-base sm:text-[clamp(1.75rem,6cqw,3.5rem)] dark:text-mist-ink"
                  />
                </Figure>
              </dd>
              <dd className="mt-2.5 text-sm text-mist-muted">
                <Figure skeletonClassName="w-2/5">
                  {deltaText(current.netRevenueVnd, previous.netRevenueVnd) ?? 'Chưa có kỳ trước'}
                </Figure>
              </dd>
            </div>
            {/* Side by side only where nine digits and more have room. */}
            <div className="grid min-w-0 grid-cols-1 gap-x-6 gap-y-4 @md:grid-cols-2 @2xl:grid-cols-1 @2xl:border-l @2xl:border-mist-line @2xl:pr-4 @2xl:pl-7 @5xl:grid-cols-2">
              <Cell
                label="Tiền thu ròng"
                value={<Money amountVnd={current.verifiedCashNetVnd} className={VALUE_CLASS} />}
                detail={deltaText(current.verifiedCashNetVnd, previous.verifiedCashNetVnd) ?? 'Đã xác nhận'}
              />
              <Cell
                label="Lợi nhuận"
                value={
                  current.profitVnd === null ? (
                    '—'
                  ) : (
                    <Money
                      amountVnd={current.profitVnd}
                      className={current.profitVnd < 0 ? `${VALUE_CLASS} text-danger dark:text-danger` : VALUE_CLASS}
                    />
                  )
                }
                detail={marginOf(current)}
              />
            </div>
          </dl>
        </section>
        <div className="mt-6 border-t border-mist-line pt-5 transition-opacity duration-250 ease-mu group-data-[pending=true]/figures:opacity-35 group-data-[pending=true]/figures:delay-120">
          <Trend report={report} />
        </div>
      </div>
      <dl
        aria-label="Đơn hàng và vốn"
        className="grid gap-5 rounded-mist bg-mist-card p-5 sm:grid-cols-3 sm:p-6 sm:[&>div+div]:border-l sm:[&>div+div]:border-mist-line sm:[&>div+div]:pl-5"
      >
        <Cell
          iconName="package"
          label="Đã giao"
          value={`${countText(current.orders)} đơn`}
          detail={`${current.cancelledOrders} hủy · ${current.refundedOrders} hoàn`}
        />
        <Cell
          iconName="receipt"
          label="Giá trị đơn trung bình"
          value={current.aovVnd === null ? '—' : <Money amountVnd={current.aovVnd} className={VALUE_CLASS} />}
          detail={
            <>
              Chi phí{' '}
              <Money amountVnd={current.expenseVnd} size="xs" className="text-mist-muted dark:text-mist-muted" />
            </>
          }
        />
        <Cell
          iconName="box"
          label="Vốn tồn kho"
          value={<Money amountVnd={stock.referenceValueVnd} className={VALUE_CLASS} />}
          detail={`${countText(stock.units)} chiếc hiện tại`}
        />
      </dl>
    </div>
  );
};
