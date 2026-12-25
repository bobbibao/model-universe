import {
  BarChartCard,
  DataTable,
  formatCompactVnd,
  FormPageSection,
  type IDataTableColumn,
  LineChartCard,
  Money,
  Select,
  StatCard,
} from '@mu/ui';
import { useState } from 'react';
import { HourMap } from './hour-map';
import { changePercent, countText, dayText } from '../utils/report';
import {
  bandSlices,
  daysText,
  discountsOf,
  funnelOf,
  hoursText,
  named,
  OPERATIONS,
  ordersByHour,
  ordersByWeekday,
  percentText,
  type PlacedOrders,
  pointText,
  priceText,
  shareOf,
  sizeSlices,
  WEEKDAYS,
} from '../utils/statistics';
import { SliceList } from './statistics-parts';

const COMPARISON = { comparisonLabel: 'so với kỳ trước', emptyComparisonLabel: 'Chưa có kỳ trước để so sánh' };

interface IHeadline {
  readonly label: string;
  readonly now: number | null;
  readonly before: number | null;
  readonly detail: string;
  readonly isMoney?: boolean;
  readonly isLowerBetter?: boolean;
  readonly isLead?: boolean;
}

const Headlines = ({ report: { current, previous } }: { readonly report: PlacedOrders }) => {
  const cancelled = shareOf(current.cancelledOrders, current.createdOrders);
  const conversion = shareOf(current.orders, current.visitors);
  const cards: readonly IHeadline[] = [
    {
      ...{ label: 'Tiền hàng đã đặt', now: current.netSalesVnd, before: previous.netSalesVnd, isMoney: true },
      detail: 'Sau giảm giá, chưa gồm phí giao và đơn hủy',
      isLead: true,
    },
    {
      ...{ label: 'Đơn đặt', now: current.orders, before: previous.orders },
      detail: `${current.units} sản phẩm · ${current.deliveredOrders} đơn đã giao trong kỳ`,
    },
    {
      ...{ label: 'Giá trị đơn trung bình', now: current.aovVnd, before: previous.aovVnd, isMoney: true },
      detail: `Giảm giá ${percentText(shareOf(current.discountVnd, current.grossSalesVnd))} tiền hàng`,
    },
    {
      ...{ label: 'Lượt ghé cửa hàng', now: current.visitors, before: previous.visitors },
      detail: `${percentText(conversion)} số đơn trên lượt ghé`,
    },
    {
      ...{ label: 'Khách mua', now: current.buyers, before: previous.buyers },
      detail: `${current.returningBuyers} khách đã từng mua trước kỳ này`,
    },
    {
      ...{ label: 'Tài khoản mới', now: current.newCustomers, before: previous.newCustomers },
      detail: `${current.reviews} đánh giá mới`,
    },
    {
      ...{ label: 'Đơn đã hủy', now: current.cancelledOrders, before: previous.cancelledOrders, isLowerBetter: true },
      detail: `${percentText(cancelled)} số đơn đã tạo`,
    },
  ];
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {cards.map(({ label, now, before, detail, isMoney = false, isLowerBetter = false, isLead = false }) => (
        <StatCard
          key={label}
          label={label}
          {...(isMoney && now !== null ? { amountVnd: now } : { value: now === null ? '—' : countText(now) })}
          changePercent={changePercent(now, before)}
          isLowerBetter={isLowerBetter}
          tone={isLead ? 'lead' : 'default'}
          detail={detail}
          {...COMPARISON}
        />
      ))}
    </div>
  );
};

const MEASURES = {
  netSalesVnd: 'Tiền hàng đã đặt',
  orders: 'Đơn đặt',
  units: 'Sản phẩm',
  visitors: 'Lượt ghé',
  productViews: 'Lượt xem sản phẩm',
  cartAdds: 'Lượt thêm vào giỏ',
  buyers: 'Khách mua',
  newCustomers: 'Tài khoản mới',
  cancelledOrders: 'Đơn hủy',
} as const;
type Measure = keyof typeof MEASURES;

const Trend = ({ report: { series, previousSeries, granularity } }: { readonly report: PlacedOrders }) => {
  const [measure, setMeasure] = useState<Measure>('netSalesVnd');
  // Point by point from the first day; the period before can have one more or less.
  const before = series.map((_, index) => previousSeries[index]?.[measure] ?? null);
  return (
    <LineChartCard
      title={`${MEASURES[measure]} theo ${granularity === 'day' ? 'ngày' : 'tháng'}`}
      headerAction={
        <Select
          aria-label="Chỉ số của biểu đồ"
          className="w-44"
          value={measure}
          options={(Object.keys(MEASURES) as Measure[]).map((value) => ({ value, label: MEASURES[value] }))}
          onValueChange={(next) => {
            setMeasure(next as Measure);
          }}
        />
      }
      categories={series.map(({ key }) => pointText(key))}
      seriesName={MEASURES[measure]}
      values={series.map((point) => point[measure])}
      {...(previousSeries.length > 0 && { comparison: { name: 'Kỳ trước', values: before } })}
      formatValue={(value) => (measure === 'netSalesVnd' ? formatCompactVnd(value) : countText(value))}
      height={290}
    />
  );
};

const Funnel = ({ report }: { readonly report: PlacedOrders }) => {
  const steps = funnelOf(report);
  return (
    <BarChartCard
      title="Phễu mua hàng"
      subtitle="Đơn đã giao tính theo ngày giao, có thể gồm đơn đặt trước kỳ này."
      isHorizontal
      categories={steps.map(({ label }) => label)}
      seriesName="Số lượng"
      values={steps.map(({ count }) => count)}
      formatValue={countText}
      height={290}
    />
  );
};

type DiscountGroup = PlacedOrders['promotions']['withDiscount'];
const PER_ORDER = { maximumFractionDigits: 1 };

/** Whether orders with a discount are larger or only cheaper. */
const DiscountComparison = ({ groups }: { readonly groups: Readonly<Record<string, DiscountGroup>> }) => (
  <div
    role="region"
    aria-label="Đơn có ưu đãi và đơn trả đủ giá"
    tabIndex={0}
    className="relative mb-4 overflow-x-auto"
  >
    <table className="w-full min-w-md text-right text-sm tabular-nums">
      <thead className="text-muted dark:text-bodydark">
        <tr>
          <td />
          {['Đơn', 'Tiền hàng', 'Trung bình một đơn', 'Sản phẩm mỗi đơn'].map((name) => (
            <th key={name} scope="col" className="py-2 pl-3 font-normal">
              {name}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {Object.entries(groups).map(([name, { orders, units, netSalesVnd }]) => (
          <tr key={name} className="border-t border-ivory-line dark:border-strokedark">
            <th scope="row" className="py-2 text-left font-medium">
              {name}
            </th>
            <td className="pl-3">{countText(orders)}</td>
            <td className="pl-3">
              <Money amountVnd={netSalesVnd} size="sm" />
            </td>
            <td className="pl-3">
              {orders === 0 ? '—' : <Money amountVnd={Math.round(netSalesVnd / orders)} size="sm" />}
            </td>
            <td className="pl-3">{orders === 0 ? '—' : (units / orders).toLocaleString('vi-VN', PER_ORDER)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);

const Promotions = ({ report }: { readonly report: PlacedOrders }) => {
  const { codes, withDiscount, withoutDiscount } = report.promotions;
  return (
    <FormPageSection title="Giảm giá trong đơn đặt">
      <DiscountComparison groups={{ 'Có ưu đãi': withDiscount, 'Trả đủ giá': withoutDiscount }} />
      <ul className="divide-y divide-ivory-line text-sm dark:divide-strokedark">
        {discountsOf(report).map(({ label, amountVnd }) => (
          <li key={label} className="flex justify-between gap-4 py-2.5">
            {label} <Money amountVnd={amountVnd} size="sm" />
          </li>
        ))}
      </ul>
      {codes.length > 0 ? <h3 className="text-sm font-semibold">Mã dùng nhiều nhất</h3> : null}
      <ul className="divide-y divide-ivory-line text-sm dark:divide-strokedark">
        {codes.map(({ code, orders, discountVnd }) => (
          <li key={code} className="flex justify-between gap-4 py-2.5">
            <span className="min-w-0 wrap-anywhere">{code ?? 'Mã riêng của thành viên'}</span>
            <span className="shrink-0 text-right">
              {orders} đơn · <Money amountVnd={discountVnd} size="sm" />
            </span>
          </li>
        ))}
      </ul>
    </FormPageSection>
  );
};

type Point = PlacedOrders['series'][number];
const COUNTS = Object.keys(MEASURES).filter((key) => key !== 'netSalesVnd') as Exclude<Measure, 'netSalesVnd'>[];
const POINT_COLUMNS: readonly IDataTableColumn<Point>[] = [
  { key: 'key', header: 'Thời gian', isEssential: true, render: ({ key }) => dayText(key) },
  {
    ...{ key: 'netSalesVnd', header: MEASURES.netSalesVnd, isEssential: true },
    render: ({ netSalesVnd }) => <Money amountVnd={netSalesVnd} size="sm" />,
  },
  ...COUNTS.map((key) => ({ key, header: MEASURES[key], render: (point: Point) => countText(point[key]) })),
];

const PointTable = ({ report: { series, granularity } }: { readonly report: PlacedOrders }) => {
  const unit = granularity === 'day' ? 'ngày' : 'tháng';
  return (
    <details>
      <summary className="cursor-pointer py-2 font-medium">Số liệu từng {unit}</summary>
      <DataTable
        columns={POINT_COLUMNS}
        data={series.toReversed()}
        rowKey={({ key }) => key}
        storageKey="admin-statistics-points"
        labels={{ tableRegion: `Số liệu từng ${unit}`, recordCount: (count) => `${count} ${unit}` }}
      />
    </details>
  );
};

const averageText = (value: number | null, unit: string) =>
  value === null ? undefined : `Trung bình ${value.toLocaleString('vi-VN')} ${unit}`;

/** Visits and orders by the day they came, before anything is delivered. */
export const OrdersTab = ({ report }: { readonly report: PlacedOrders }) => {
  const { operations, searches } = report;
  return (
    <div className="space-y-4">
      <Headlines report={report} />
      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <Trend report={report} />
        <Funnel report={report} />
      </div>
      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-2">
        <BarChartCard
          title="Đơn đặt theo thứ"
          categories={WEEKDAYS}
          seriesName="Đơn đặt"
          values={ordersByWeekday(report)}
          formatValue={countText}
          height={210}
        />
        <BarChartCard
          title="Đơn đặt theo giờ"
          categories={ordersByHour(report).map((_, hour) => `${hour}h`)}
          seriesName="Đơn đặt"
          values={ordersByHour(report)}
          formatValue={countText}
          height={210}
        />
      </div>
      <HourMap report={report} />
      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-2">
        <Promotions report={report} />
        <FormPageSection title="Khách tìm gì nhiều nhất" className="p-4 sm:p-5">
          {searches.length === 0 ? <p className="text-sm">Chưa có lượt tìm nào trong kỳ.</p> : null}
          <ol className="divide-y divide-ivory-line text-sm dark:divide-strokedark">
            {searches.map(({ query, count }) => (
              <li key={query} className="flex justify-between gap-4 py-1.5">
                <span className="min-w-0 wrap-anywhere">{query}</span>
                <span className="shrink-0">{count} lần</span>
              </li>
            ))}
          </ol>
        </FormPageSection>
      </div>
      <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2 xl:grid-cols-3">
        <SliceList title="Giá trị đơn" slices={bandSlices(report.orderValues, priceText)} unit="đơn" />
        <SliceList title="Số sản phẩm mỗi đơn" slices={sizeSlices(report.orderSizes)} unit="đơn" />
        <SliceList
          title="Thời gian xác nhận đơn"
          description={averageText(operations.confirmHoursAverage, 'giờ')}
          slices={bandSlices(operations.confirmHours, hoursText)}
          unit="đơn"
          hasAmounts={false}
        />
        <SliceList
          title="Thời gian đến khi giao xong"
          description={averageText(operations.deliveryDaysAverage, 'ngày')}
          slices={bandSlices(operations.deliveryDays, daysText)}
          unit="đơn"
          hasAmounts={false}
        />
        {OPERATIONS.map(({ key, title, labels }) => (
          <SliceList
            key={key}
            title={title}
            slices={named(operations[key], labels)}
            unit={key === 'returnStatuses' ? 'yêu cầu' : 'đơn'}
            hasAmounts={key !== 'returnStatuses'}
          />
        ))}
      </div>
      <PointTable report={report} />
    </div>
  );
};
