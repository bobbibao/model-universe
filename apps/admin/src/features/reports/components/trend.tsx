import { formatCompactVnd, LineChartCard } from '@mu/ui';
import { type ReactNode, useMemo } from 'react';
import { countText } from '../utils/report';
import { type PlacedOrders, pointText } from '../utils/statistics';

export const MEASURES = {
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
export type Measure = keyof typeof MEASURES;

interface ITrendProps {
  readonly report: PlacedOrders;
  readonly measure: Measure;
  readonly headerAction?: ReactNode;
}

/** One measure over the period, against the period before as a dashed line. */
export const Trend = ({ report: { series, previousSeries, granularity }, measure, headerAction }: ITrendProps) => {
  const categories = useMemo(() => series.map(({ key }) => pointText(key)), [series]);
  // Point by point from the first day; the period before can have one more or less.
  const before = series.map((_, index) => previousSeries[index]?.[measure] ?? null);
  return (
    <LineChartCard
      title={`${MEASURES[measure]} theo ${granularity === 'day' ? 'ngày' : 'tháng'}`}
      headerAction={headerAction}
      categories={categories}
      seriesName={MEASURES[measure]}
      values={series.map((point) => point[measure])}
      {...(previousSeries.length > 0 && { comparison: { name: 'Kỳ trước', values: before } })}
      formatValue={(value) => (measure === 'netSalesVnd' ? formatCompactVnd(value) : countText(value))}
      height={290}
      isFilling
    />
  );
};
