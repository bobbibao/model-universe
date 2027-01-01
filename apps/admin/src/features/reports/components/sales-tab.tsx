import { Arrive, CHART_BAD, formatCompactVnd, Money, PillChoice, SeriesChartCard } from '@mu/ui';
import { useDeferredValue, useMemo, useState } from 'react';
import { countText, dayText } from '../utils/report';
import {
  bandSlices,
  byHour,
  byWeekday,
  type PlacedOrders,
  pointText,
  priceText,
  shareOf,
  sizeSlices,
  WEEKDAYS,
  percentText,
} from '../utils/statistics';
import { HourMap } from './hour-map';
import { Figures, FigureTable, type IFigure, Pair, Section, SliceList } from './statistics-parts';
import { type Measure, MEASURES, Trend } from './trend';

const HOURS = Array.from({ length: 24 }, (_, hour) => `${hour}h`);
const compactVnd = (value: number): string => formatCompactVnd(value);
const ratioOf = (part: number, whole: number, decimals: number): number | null =>
  whole === 0 ? null : Number((part / whole).toFixed(decimals));

const MeasurePicker = ({
  measure,
  onPick,
}: {
  readonly measure: Measure;
  readonly onPick: (next: Measure) => void;
}) => (
  <PillChoice
    isFramed
    label="Chỉ số của biểu đồ"
    options={(Object.keys(MEASURES) as Measure[]).map((value) => ({
      ...{ value, label: MEASURES[value], isPressed: value === measure },
    }))}
    onPick={onPick}
  />
);

const salesFigures = ({ current, previous }: PlacedOrders): readonly IFigure[] => [
  {
    label: 'Tiền hàng theo giá niêm yết',
    ...{ now: current.grossSalesVnd, before: previous.grossSalesVnd, unit: 'money' },
  },
  {
    ...{ label: 'Giảm giá trên đơn', now: current.discountVnd, before: previous.discountVnd, unit: 'money' },
    ...{ detail: `${percentText(shareOf(current.discountVnd, current.grossSalesVnd))} tiền hàng`, isLowerBetter: true },
  },
  {
    ...{ label: 'Tiền hàng đã đặt', now: current.netSalesVnd, before: previous.netSalesVnd, unit: 'money' },
    isLead: true,
  },
  {
    ...{ label: 'Đã giao', now: current.deliveredSalesVnd, before: previous.deliveredSalesVnd, unit: 'money' },
    detail: `${countText(current.deliveredOrders)} đơn · ${countText(current.deliveredUnits)} sản phẩm`,
  },
];

const orderFigures = ({ current, series, granularity }: PlacedOrders): readonly IFigure[] => [
  {
    ...{ label: 'Sản phẩm mỗi đơn', now: ratioOf(current.units, current.orders, 2) },
    detail: `${countText(current.units)} sản phẩm trong ${countText(current.orders)} đơn`,
  },
  {
    ...{ label: 'Giá trung bình một sản phẩm', now: ratioOf(current.netSalesVnd, current.units, 0), unit: 'money' },
    detail: 'Tiền hàng đã đặt chia số sản phẩm',
  },
  {
    ...{ label: 'Phí giao thu của khách', now: current.shippingFeeVnd, unit: 'money' },
    detail: 'Trên các đơn đã đặt',
  },
  {
    label: `Khách mua mỗi ${granularity === 'day' ? 'ngày' : 'tháng'}`,
    now: ratioOf(
      series.reduce((sum, { buyers }) => sum + buyers, 0),
      series.length,
      1,
    ),
    detail: 'Trung bình trong kỳ',
  },
];

const Composition = ({ report: { series, previousSeries } }: { readonly report: PlacedOrders }) => {
  const categories = useMemo(() => series.map(({ key }) => pointText(key)), [series]);
  const sales = series.map(({ netSalesVnd }) => netSalesVnd);
  const running = (values: readonly number[]) =>
    values.map((_, index) => values.slice(0, index + 1).reduce((sum, value) => sum + value, 0));
  const before = series.map((_, index) => previousSeries[index]?.netSalesVnd ?? 0);
  return (
    <>
      <Pair>
        <SeriesChartCard
          isFilling
          title="Thu về, giảm giá và hỗ trợ phí giao"
          categories={categories}
          series={[
            { name: 'Tiền hàng đã đặt', type: 'bar', values: sales },
            { name: 'Giảm giá', type: 'bar', values: series.map(({ discountVnd }) => discountVnd) },
            {
              ...{ name: 'Hỗ trợ phí giao', type: 'bar', color: CHART_BAD },
              values: series.map(({ shippingDiscountVnd }) => shippingDiscountVnd),
            },
          ]}
          formatValue={compactVnd}
        />
        <SeriesChartCard
          isFilling
          title="Tiền hàng và giá trị đơn trung bình"
          subtitle="Giá trị đơn trung bình theo trục bên phải"
          categories={categories}
          series={[
            { name: 'Tiền hàng đã đặt', type: 'bar', values: sales },
            {
              ...{ name: 'Giá trị đơn trung bình', type: 'line', isOnRight: true },
              values: series.map(({ netSalesVnd, orders }) => (orders === 0 ? 0 : Math.round(netSalesVnd / orders))),
            },
          ]}
          formatValue={compactVnd}
        />
      </Pair>
      <Pair>
        <SeriesChartCard
          isFilling
          title="Tiền hàng cộng dồn"
          subtitle="Từ ngày đầu của kỳ"
          categories={categories}
          series={[
            { name: 'Kỳ này', type: 'line', values: running(sales) },
            {
              name: 'Kỳ trước',
              type: 'line',
              color: 'var(--color-mist-haze)',
              isDashed: true,
              values: running(before),
            },
          ]}
          formatValue={compactVnd}
        />
        <KeptAndCancelled report={{ series }} />
      </Pair>
    </>
  );
};

export const KeptAndCancelled = ({ report: { series } }: { readonly report: Pick<PlacedOrders, 'series'> }) => (
  <SeriesChartCard
    isFilling
    title="Đơn giữ lại và đơn hủy"
    subtitle="Theo ngày đặt đơn"
    categories={series.map(({ key }) => pointText(key))}
    series={[
      { name: 'Đơn giữ lại', type: 'bar', values: series.map(({ orders }) => orders) },
      { name: 'Đơn hủy', type: 'bar', color: CHART_BAD, values: series.map(({ cancelledOrders }) => cancelledOrders) },
    ]}
    formatValue={countText}
  />
);

/** What was ordered and for how much, by the day the order was placed. */
export const SalesTab = ({ report }: { readonly report: PlacedOrders }) => {
  const [measure, setMeasure] = useState<Measure>('netSalesVnd');
  // The choice answers first, and the chart is drawn right after it.
  const shown = useDeferredValue(measure);
  const unit = report.granularity === 'day' ? 'ngày' : 'tháng';
  return (
    <div className="space-y-8">
      <Section title="Diễn biến" note="Chọn chỉ số để xem theo thời gian">
        <Figures figures={salesFigures(report)} />
        <Arrive className="grid min-w-0">
          <Trend
            report={report}
            measure={shown}
            headerAction={<MeasurePicker measure={measure} onPick={setMeasure} />}
          />
        </Arrive>
      </Section>
      <Section title={`Chi tiết từng ${unit}`}>
        <Composition report={report} />
      </Section>
      <Section title="Khi nào khách mua" note="Giờ Việt Nam">
        <Pair>
          <SeriesChartCard
            isFilling
            title="Theo thứ trong tuần"
            subtitle="Số đơn theo trục bên phải"
            categories={WEEKDAYS}
            series={[
              { name: 'Tiền hàng', type: 'bar', values: byWeekday(report, 'netSalesVnd') },
              { name: 'Đơn đặt', type: 'line', isOnRight: true, values: byWeekday(report, 'orders') },
            ]}
            formatValue={compactVnd}
            formatRightValue={countText}
          />
          <SeriesChartCard
            isFilling
            title="Theo giờ trong ngày"
            subtitle="Tiền hàng theo trục bên phải"
            categories={HOURS}
            series={[
              { name: 'Đơn đặt', type: 'bar', values: byHour(report, 'orders') },
              {
                name: 'Tiền hàng',
                type: 'line',
                isOnRight: true,
                values: byHour(report, 'netSalesVnd'),
              },
            ]}
            formatValue={countText}
            formatRightValue={compactVnd}
          />
        </Pair>
        <Arrive className="grid min-w-0">
          <HourMap report={report} />
        </Arrive>
      </Section>
      <Section title="Đơn hàng trông thế nào" note="Giá trị và số sản phẩm trong mỗi đơn">
        <Figures figures={orderFigures(report)} />
        <Pair>
          <SliceList title="Giá trị đơn" slices={bandSlices(report.orderValues, priceText)} unit="đơn" />
          <SliceList title="Số sản phẩm mỗi đơn" slices={sizeSlices(report.orderSizes)} unit="đơn" />
        </Pair>
      </Section>
      <Arrive className="grid min-w-0">
        {' '}
        <FigureTable
          title={`Số liệu từng ${unit}`}
          emptyText="Chưa có số liệu trong kỳ."
          rows={report.series.toReversed()}
          rowKey={({ key }) => key}
          columns={[
            { header: 'Thời gian', render: ({ key }) => dayText(key) },
            { header: 'Tiền hàng', render: ({ netSalesVnd }) => <Money amountVnd={netSalesVnd} size="sm" /> },
            { header: 'Giá niêm yết', render: ({ grossSalesVnd }) => <Money amountVnd={grossSalesVnd} size="sm" /> },
            { header: 'Giảm giá', render: ({ discountVnd }) => <Money amountVnd={discountVnd} size="sm" /> },
            { header: 'Đơn', render: ({ orders }) => countText(orders) },
            { header: 'Đơn hủy', render: ({ cancelledOrders }) => countText(cancelledOrders) },
            { header: 'Sản phẩm', render: ({ units }) => countText(units) },
            { header: 'Khách mua', render: ({ buyers }) => countText(buyers) },
            { header: 'Lượt ghé', render: ({ visitors }) => countText(visitors) },
            { header: 'Lượt xem', render: ({ productViews }) => countText(productViews) },
            { header: 'Thêm giỏ', render: ({ cartAdds }) => countText(cartAdds) },
            { header: 'Tài khoản mới', render: ({ newCustomers }) => countText(newCustomers) },
          ]}
        />
      </Arrive>
    </div>
  );
};
