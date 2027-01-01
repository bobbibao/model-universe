import { Arrive, CHART_BAD, formatCompactVnd, Money, SeriesChartCard } from '@mu/ui';
import { countText } from '../utils/report';
import {
  type CustomerStatistics,
  discountsOf,
  percentText,
  type PlacedOrders,
  pointText,
  shareOf,
} from '../utils/statistics';
import { Figures, FigureTable, type IFigure, Pair, Ranking, Section } from './statistics-parts';

interface IPromotionsTabProps {
  readonly orders: PlacedOrders;
  readonly points: CustomerStatistics['points'];
}

const figuresOf = ({ orders: { current, previous }, points }: IPromotionsTabProps): readonly IFigure[] => [
  {
    ...{ label: 'Tổng giảm giá', now: current.discountVnd + current.shippingDiscountVnd, unit: 'money', isLead: true },
    ...{ before: previous.discountVnd + previous.shippingDiscountVnd, isLowerBetter: true },
  },
  {
    ...{ label: 'Giảm trên tiền hàng', now: shareOf(current.discountVnd, current.grossSalesVnd), unit: 'percent' },
    detail: 'Trên giá niêm yết',
  },
  {
    ...{ label: 'Hỗ trợ phí giao', now: current.shippingDiscountVnd, before: previous.shippingDiscountVnd },
    ...{ unit: 'money', isLowerBetter: true },
  },
  { label: 'Điểm đã dùng', now: points.used, detail: `Khách tích ${countText(points.earned)} điểm trong kỳ` },
];

type DiscountGroup = PlacedOrders['promotions']['withDiscount'];
const perOrder = (amount: number, { orders }: DiscountGroup): number | null => (orders === 0 ? null : amount / orders);

/** Whether orders with a discount are larger or only cheaper. */
const DiscountComparison = ({ promotions: { withDiscount, withoutDiscount } }: Pick<PlacedOrders, 'promotions'>) => (
  <FigureTable
    title="Đơn có ưu đãi và đơn trả đủ giá"
    description="Ưu đãi gồm giá thành viên, mã, hỗ trợ phí giao và điểm"
    emptyText=""
    rows={[
      { name: 'Có ưu đãi', group: withDiscount },
      { name: 'Trả đủ giá', group: withoutDiscount },
    ]}
    rowKey={({ name }) => name}
    columns={[
      { header: 'Đơn hàng', render: ({ name }) => name },
      { header: 'Đơn', render: ({ group }) => countText(group.orders) },
      { header: 'Tiền hàng', render: ({ group }) => <Money amountVnd={group.netSalesVnd} size="sm" /> },
      {
        header: 'Trung bình một đơn',
        render: ({ group }) => {
          const average = perOrder(group.netSalesVnd, group);
          return average === null ? '—' : <Money amountVnd={Math.round(average)} size="sm" />;
        },
      },
      {
        header: 'Sản phẩm mỗi đơn',
        render: ({ group }) =>
          perOrder(group.units, group)?.toLocaleString('vi-VN', { maximumFractionDigits: 1 }) ?? '—',
      },
    ]}
  />
);

/** What the shop gave away, through what, and whether it brought larger orders. */
export const PromotionsTab = (reports: IPromotionsTabProps) => {
  const { orders } = reports;
  const { series, promotions } = orders;
  return (
    <div className="space-y-4">
      <Section title="Tổng quan ưu đãi" note="So với kỳ trước">
        <Figures figures={figuresOf(reports)} />
      </Section>
      <Arrive className="grid min-w-0">
        {' '}
        <SeriesChartCard
          title="Giảm giá theo thời gian"
          subtitle="Tỉ lệ giảm trên giá niêm yết theo trục bên phải"
          categories={series.map(({ key }) => pointText(key))}
          series={[
            {
              ...{ name: 'Giảm giá trên đơn', type: 'bar' },
              values: series.map(({ discountVnd }) => discountVnd),
            },
            {
              ...{ name: 'Hỗ trợ phí giao', type: 'bar', color: CHART_BAD },
              values: series.map(({ shippingDiscountVnd }) => shippingDiscountVnd),
            },
            {
              ...{ name: 'Tỉ lệ giảm', type: 'line', isOnRight: true },
              values: series.map(({ discountVnd, grossSalesVnd }) => shareOf(discountVnd, grossSalesVnd) ?? 0),
            },
          ]}
          formatValue={(value) => formatCompactVnd(value)}
          formatRightValue={percentText}
        />
      </Arrive>
      <Section title="Nguồn ưu đãi và mã">
        <Pair>
          <Ranking
            title="Giảm giá đến từ đâu"
            emptyText=""
            items={discountsOf(orders).toSorted((one, other) => other.amountVnd - one.amountVnd)}
            itemKey={({ label }) => label}
            nameOf={({ label }) => label}
            detailOf={({ amountVnd }) => <Money amountVnd={amountVnd} size="sm" />}
          />
          <Ranking
            title="Mã dùng nhiều nhất"
            emptyText="Chưa có mã nào được dùng."
            items={promotions.codes}
            itemKey={({ code }) => code ?? ''}
            nameOf={({ code }) => code ?? 'Mã riêng của thành viên'}
            detailOf={({ orders: count, discountVnd }) => (
              <>
                {countText(count)} đơn · <Money amountVnd={discountVnd} size="sm" />
              </>
            )}
          />
        </Pair>
      </Section>
      <Section title="Ưu đãi có kéo đơn không">
        <Arrive className="grid min-w-0">
          <DiscountComparison promotions={promotions} />
        </Arrive>
      </Section>
    </div>
  );
};
