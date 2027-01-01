import {
  Arrive,
  arrivingRow,
  CountUp,
  formatCompactVnd,
  Icon,
  type IconName,
  LineChartCard,
  Money,
  PillChoice,
} from '@mu/ui';
import { type ReactNode, useDeferredValue, useState } from 'react';
import { Figure } from './figure';
import { FigureStrip } from './figure-strip';
import { type BusinessReport, changePercent, countText, dayText } from '../utils/report';

const percentOf = (value: number): string => value.toLocaleString('vi-VN', { maximumFractionDigits: 1 });

const MEASURES = {
  netRevenueVnd: 'Doanh thu thuần',
  profitVnd: 'Lợi nhuận',
  verifiedCashNetVnd: 'Tiền thu ròng',
  expenseVnd: 'Chi phí',
} as const;
type Measure = keyof typeof MEASURES;

const Trend = ({ report: { series, granularity } }: { readonly report: BusinessReport }) => {
  const [picked, setPicked] = useState<Measure>('netRevenueVnd');
  // The choice answers first, and the chart is drawn right after it.
  const measure = useDeferredValue(picked);
  return (
    <LineChartCard
      className="min-w-0"
      title={`${MEASURES[measure]} theo ${granularity === 'day' ? 'ngày' : 'tháng'}`}
      subtitle={measure === 'profitVnd' ? 'Kỳ chưa đủ dữ liệu đối soát được để trống.' : undefined}
      headerAction={
        <PillChoice
          isFramed
          label="Chỉ số của biểu đồ"
          options={(Object.keys(MEASURES) as Measure[]).map((value) => ({
            ...{ value, label: MEASURES[value], isPressed: value === picked },
          }))}
          onPick={setPicked}
        />
      }
      categories={series.map(({ date }) =>
        granularity === 'day' ? dayText(date).slice(0, 'DD/MM'.length) : dayText(date).slice('DD/'.length),
      )}
      seriesName={MEASURES[measure]}
      values={series.map((point) => point[measure])}
      formatValue={(value) => formatCompactVnd(value)}
      height={290}
      isFilling
      emptyLabel="Chưa có số liệu trong kỳ"
    />
  );
};

const CHIP_TONES = {
  good: 'bg-mist-good text-mist-good-ink',
  bad: 'bg-rose-200 text-rose-950',
  plain: 'bg-mist-deep text-mist-ink',
} as const;

const Chip = ({ tone, children }: { readonly tone: keyof typeof CHIP_TONES; readonly children: ReactNode }) => (
  <span
    className={`inline-flex animate-pop rounded-full px-2.5 py-0.5 font-medium [animation-delay:700ms] ${CHIP_TONES[tone]}`}
  >
    {children}
  </span>
);

interface IDeltaProps {
  readonly now: number | null;
  readonly before: number | null;
  /** What stands there when the period before has nothing to compare with. */
  readonly otherwise: string;
  /** More of a cost is not good news. */
  readonly isNeutral?: boolean;
}

const Delta = ({ now, before, otherwise, isNeutral = false }: IDeltaProps) => {
  const delta = changePercent(now, before);
  if (delta === null) return otherwise;
  const tone = isNeutral || delta === 0 ? 'plain' : delta > 0 ? 'good' : 'bad';
  return <Chip tone={tone}>{`${delta > 0 ? '+' : ''}${percentOf(delta)}% so với kỳ trước`}</Chip>;
};

// Nine digits fit the narrowest card, and on a phone two cards stand next to each other.
const AMOUNT_CLASS =
  'leading-tight font-semibold tracking-[-0.035em] text-mist-ink max-sm:text-base sm:text-[clamp(1.25rem,11cqw,2rem)] dark:text-mist-ink';

const Amount = ({ amountVnd, className = '' }: { readonly amountVnd: number; readonly className?: string }) => (
  <CountUp value={amountVnd}>
    {(shown) => <Money amountVnd={shown} className={`${AMOUNT_CLASS} ${className}`} />}
  </CountUp>
);

interface ICardProps {
  readonly label: string;
  readonly iconName: IconName;
  readonly value: ReactNode;
  readonly detail: ReactNode;
  readonly order: number;
}

/** One figure: its icon, how much it is, what it is, and how it compares. */
const KeyCard = ({ label, iconName, value, detail, order }: ICardProps) => (
  <Arrive
    order={order}
    className="@container relative flex min-w-0 snap-start flex-col rounded-mist bg-mist-card p-4 pt-14 sm:p-5 sm:pt-16"
  >
    <dt className="order-2 mt-1 text-sm font-medium text-mist-muted">
      <Icon name={iconName} size={24} className="absolute top-4 left-4 text-mist-ink sm:top-5 sm:left-5" />
      {label}
    </dt>
    <dd className="order-1">
      <Figure>{value}</Figure>
    </dd>
    <dd className="order-3 mt-2.5 min-h-5 text-xs text-mist-muted">
      <Figure skeletonClassName="w-1/2">{detail}</Figure>
    </dd>
  </Arrive>
);

const Profit = ({ report: { current } }: { readonly report: BusinessReport }) => {
  const { profitVnd, marginPercent } = current;
  return (
    <Arrive from="left" order={5} className="@container min-w-0 rounded-mist bg-mist-card p-5">
      <dt className="text-lg font-semibold tracking-tight">Lợi nhuận</dt>
      <dd className="mt-1.5">
        <Figure>
          {profitVnd === null ? (
            <span className={AMOUNT_CLASS}>—</span>
          ) : (
            <Amount amountVnd={profitVnd} className={profitVnd < 0 ? 'text-danger dark:text-danger' : ''} />
          )}
        </Figure>
      </dd>
      <dd className="mt-3 text-xs text-mist-muted">
        <Figure skeletonClassName="w-1/2">
          {marginPercent === null ? (
            <span>{profitVnd === null ? 'Chưa đủ hồ sơ đối soát' : 'Chưa có doanh thu dương'}</span>
          ) : (
            <>
              <Chip tone={marginPercent < 0 ? 'bad' : 'good'}>Biên {percentOf(marginPercent)}%</Chip>
              <span aria-hidden="true" className="mt-3 block h-2 overflow-hidden rounded-full bg-mist-line/70">
                <span
                  className="block h-full origin-left animate-grow-x rounded-full bg-lead transition-[width] duration-700 ease-mu"
                  style={{ width: `${Math.min(100, Math.max(0, marginPercent))}%` }}
                />
              </span>
              <span className="mt-2 block">Trên doanh thu thuần của kỳ</span>
            </>
          )}
        </Figure>
      </dd>
    </Arrive>
  );
};

/** What became of the orders of the period, in the words of the report. */
const Delivered = ({ report: { current } }: { readonly report: BusinessReport }) => {
  const rows = [
    ['Sản phẩm đã bán', current.soldUnits],
    ['Đơn hủy', current.cancelledOrders],
    ['Đơn có hoàn tiền', current.refundedOrders],
  ] as const;
  return (
    <Arrive from="left" order={7} className="flex min-w-0 grow flex-col overflow-clip rounded-mist bg-mist-card p-5">
      <dt className="text-lg font-semibold tracking-tight">Đã giao</dt>
      <dd className="mt-1 text-4xl leading-tight font-semibold tracking-[-0.04em] tabular-nums">
        <Figure>
          <CountUp value={current.orders}>{(shown) => `${countText(shown)} đơn`}</CountUp>
        </Figure>
      </dd>
      <dd className="mt-3 grow">
        <ul className="flex h-full flex-col gap-1.5 text-sm">
          {rows.map(([label, count], index) => {
            const { className, style } = arrivingRow(index);
            return (
              <li
                key={label}
                style={style}
                className={`flex min-h-10 grow items-center justify-between gap-2 rounded-2xl bg-mist/80 px-3.5 text-mist-muted ${className}`}
              >
                {label}
                <Figure className="min-w-8 text-right font-semibold text-mist-ink tabular-nums">
                  {countText(count)}
                </Figure>
              </li>
            );
          })}
        </ul>
      </dd>
    </Arrive>
  );
};

interface IHeadlineFiguresProps {
  readonly report: BusinessReport;
  /** Stands at the end of the title row. */
  readonly action: ReactNode;
}

/** What the shop earned in the period: the key figures in one row, then the profit beside its course by day. */
export const HeadlineFigures = ({ report, action }: IHeadlineFiguresProps) => {
  const { current, previous, stock } = report;
  return (
    <div className="@container flex h-full min-w-0 flex-col gap-4">
      <FigureStrip
        label="Tổng quan nhanh"
        title="Kết quả kinh doanh"
        description={`${dayText(report.from)} đến ${dayText(report.to)}, so với ${dayText(report.previousFrom)} đến ${dayText(report.previousTo)}`}
        action={action}
      >
        <KeyCard
          order={1}
          iconName="trend"
          label="Doanh thu thuần"
          value={<Amount amountVnd={current.netRevenueVnd} />}
          detail={<Delta now={current.netRevenueVnd} before={previous.netRevenueVnd} otherwise="Chưa có kỳ trước" />}
        />
        <KeyCard
          order={2}
          iconName="wallet"
          label="Tiền thu ròng"
          value={<Amount amountVnd={current.verifiedCashNetVnd} />}
          detail={
            <Delta now={current.verifiedCashNetVnd} before={previous.verifiedCashNetVnd} otherwise="Đã xác nhận" />
          }
        />
        <KeyCard
          order={3}
          iconName="receipt"
          label="Giá trị đơn trung bình"
          value={
            current.aovVnd === null ? <span className={AMOUNT_CLASS}>—</span> : <Amount amountVnd={current.aovVnd} />
          }
          detail={<Delta now={current.aovVnd} before={previous.aovVnd} otherwise="Chưa có kỳ trước" />}
        />
        <KeyCard
          order={4}
          iconName="calculator"
          label="Chi phí"
          value={<Amount amountVnd={current.expenseVnd} />}
          detail={
            <Delta isNeutral now={current.expenseVnd} before={previous.expenseVnd} otherwise="Chưa có kỳ trước" />
          }
        />
        <KeyCard
          order={5}
          iconName="box"
          label="Vốn tồn kho"
          value={<Amount amountVnd={stock.referenceValueVnd} />}
          detail={`${countText(stock.units)} chiếc hiện tại`}
        />
      </FigureStrip>
      {/* Above the room that the row of cards keeps below itself, which would take the clicks otherwise. */}
      <div className="relative grid flex-1 gap-4 @3xl:grid-cols-[minmax(0,15.5rem)_minmax(0,1fr)]">
        <dl className="grid gap-4 text-mist-ink @xl:max-@3xl:grid-cols-2 @3xl:flex @3xl:flex-col">
          <Profit report={report} />
          <Delivered report={report} />
        </dl>
        <Arrive
          order={6}
          className="grid min-w-0 transition-opacity duration-250 ease-mu group-data-[pending=true]/figures:opacity-45 group-data-[pending=true]/figures:delay-120"
        >
          <Trend report={report} />
        </Arrive>
      </div>
    </div>
  );
};
