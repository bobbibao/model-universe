import { formatVnd } from '@mu/ui';
import { countText } from './report';
import {
  conversionOf,
  type CustomerStatistics,
  percentText,
  type PlacedOrders,
  type ProductStatistics,
  shareOf,
  WEEKDAYS,
} from './statistics';

export interface IInsight {
  readonly tone: 'good' | 'warning' | 'info';
  readonly title: string;
  readonly text: string;
}

const MAX_INSIGHTS = 4;
/** More orders cancelled than this deserve a look. */
const HIGH_CANCEL_PERCENT = 15;

interface IReports {
  readonly orders: PlacedOrders;
  readonly products: ProductStatistics;
  readonly customers: CustomerStatistics;
}

const orderInsights = ({ current, hours }: PlacedOrders): (IInsight | false)[] => {
  const conversion = conversionOf(current);
  const cancelled = shareOf(current.cancelledOrders, current.createdOrders) ?? 0;
  const [busiest] = hours.toSorted((one, other) => other.orders - one.orders);
  return [
    {
      tone: 'info',
      title: `${countText(current.units)} sản phẩm · ${countText(current.orders)} đơn`,
      text: `Tiền hàng ${formatVnd(current.netSalesVnd)}, đã giao ${countText(current.deliveredOrders)} đơn.`,
    },
    busiest !== undefined && {
      tone: 'good',
      title: `Giờ chốt đơn: ${WEEKDAYS[busiest.weekday]} ${busiest.hour}:00`,
      text: 'Khung giờ có nhiều đơn nhất. Nên lên bài, phát trực tiếp hoặc mở đợt giảm giá lúc này.',
    },
    conversion !== null && {
      tone: 'info',
      title: `Chuyển đổi ${percentText(conversion)}`,
      text: `${countText(current.visitors)} lượt ghé, ${countText(current.orders)} đơn được đặt.`,
    },
    cancelled >= HIGH_CANCEL_PERCENT && {
      tone: 'warning',
      title: `Tỉ lệ hủy ${percentText(cancelled)}`,
      text: 'Cao hơn mức thường gặp. Xem lý do hủy ở mục Vận hành.',
    },
  ];
};

const productInsights = ({ bestSellers: [best], toRestock, stock }: ProductStatistics): (IInsight | false)[] => [
  best !== undefined && {
    tone: 'good',
    title: 'Mẫu bán chạy nhất',
    text: `${best.name}: ${countText(best.units)} chiếc, ${formatVnd(best.netSalesVnd)}.`,
  },
  toRestock[0] !== undefined && {
    tone: 'warning',
    title: `${toRestock.length} mẫu hết hàng vẫn được hỏi`,
    text: `Nên nhập lại: ${toRestock[0].name}.`,
  },
  stock.slowMovers > 0 && {
    tone: 'warning',
    title: `${countText(stock.slowMovers)} mẫu tồn lâu`,
    text: 'Còn hàng nhưng hơn 60 ngày chưa bán. Có thể đưa vào đợt giảm giá.',
  },
];

const customerInsights = ({ checkouts: { abandoned } }: CustomerStatistics): (IInsight | false)[] => [
  abandoned.length > 0 && {
    tone: 'warning',
    title: `${abandoned.length} khách bỏ dở thanh toán`,
    text: `Giỏ ${formatVnd(abandoned.reduce((sum, { totalVnd }) => sum + totalVnd, 0))} chưa trả. Danh sách ở mục Khách hàng.`,
  },
];

/** What a busy owner reads first: the warnings, then the good news, in one row. */
export const insightsOf = ({ orders, products, customers }: IReports): readonly IInsight[] => {
  const known = [...customerInsights(customers), ...productInsights(products), ...orderInsights(orders)].filter(
    (insight) => insight !== false,
  );
  return [...known.filter(({ tone }) => tone === 'warning'), ...known.filter(({ tone }) => tone !== 'warning')].slice(
    0,
    MAX_INSIGHTS,
  );
};

export interface IMoneyStep {
  readonly label: string;
  readonly amountVnd: number;
  readonly kind: 'start' | 'minus' | 'result';
}

/** From the listed prices to what the shop keeps, at the costs of today. */
export const moneySteps = ({ current }: PlacedOrders, { profit }: ProductStatistics): readonly IMoneyStep[] => [
  { label: 'Tiền hàng theo giá niêm yết', amountVnd: current.grossSalesVnd, kind: 'start' },
  { label: 'Giảm giá trên đơn', amountVnd: current.discountVnd, kind: 'minus' },
  { label: 'Tiền hàng đã đặt', amountVnd: current.netSalesVnd, kind: 'result' },
  { label: 'Hỗ trợ phí giao', amountVnd: current.shippingDiscountVnd, kind: 'minus' },
  {
    ...{ label: `Giá vốn (${profit.coveredUnits}/${profit.units} sản phẩm có giá vốn)`, amountVnd: profit.costVnd },
    kind: 'minus',
  },
  {
    ...{ label: 'Lãi gộp ước tính', amountVnd: profit.grossProfitVnd - current.shippingDiscountVnd },
    kind: 'result',
  },
];
