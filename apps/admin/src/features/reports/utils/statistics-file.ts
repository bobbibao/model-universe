import { formatDateTime } from '@mu/ui';
import { roundOne } from '../../../lib/utils/percent';
import { tierText } from '../../pricing/utils/price';
import { changePercent, dayText } from './report';
import {
  bandSlices,
  byHour,
  byWeekday,
  CONDITIONS,
  type Customer,
  type CustomerStatistics,
  daysText,
  discountsOf,
  funnelOf,
  hoursText,
  named,
  OPERATIONS,
  type PlacedOrders,
  priceText,
  type ProductStatistics,
  type RankedProduct,
  SEGMENTS,
  sizeSlices,
  type Slice,
  sourceText,
  WEEKDAYS,
} from './statistics';

type Row = readonly (string | number | null)[];

const genderText = (gender: Customer['gender']): string | null => {
  if (gender === null) return null;
  return gender === 'M' ? 'Nam' : 'Nữ';
};

const titleRows = (title: string, { from, to }: { readonly from: string; readonly to: string }): Row[] => [
  [title, `${dayText(from)} - ${dayText(to)}`],
];
const sliceRows = (title: string, slices: readonly Slice[], amount = 'Tiền hàng'): Row[] =>
  slices.length === 0 ? [] : [[], [title, 'Số lượng', amount], ...slices.map((slice): Row => rowOf(slice))];
const rowOf = ({ label, count, amountVnd }: Slice): Row => [label, count, amountVnd];
const dateOf = (at: string | null): string | null => (at === null ? null : formatDateTime(at));

const TOTALS = [
  ['netSalesVnd', 'Tiền hàng sau giảm giá'],
  ['grossSalesVnd', 'Tiền hàng trước giảm giá'],
  ['discountVnd', 'Giảm giá trên đơn'],
  ['shippingDiscountVnd', 'Hỗ trợ phí giao'],
  ['shippingFeeVnd', 'Phí giao'],
  ['orders', 'Đơn đặt'],
  ['units', 'Sản phẩm trong đơn'],
  ['aovVnd', 'Giá trị đơn trung bình'],
  ['deliveredOrders', 'Đơn đã giao'],
  ['deliveredUnits', 'Sản phẩm đã giao'],
  ['deliveredSalesVnd', 'Tiền hàng đã giao'],
  ['createdOrders', 'Đơn đã tạo, tính cả đơn hủy'],
  ['cancelledOrders', 'Đơn đã hủy'],
  ['newCustomers', 'Tài khoản mới'],
  ['buyers', 'Khách mua'],
  ['returningBuyers', 'Khách quay lại mua'],
  ['visitors', 'Lượt ghé cửa hàng'],
  ['productViews', 'Lượt xem sản phẩm'],
  ['reviews', 'Đánh giá'],
  ['ratingAverage', 'Điểm đánh giá trung bình'],
] as const;

export const placedOrderRows = (report: PlacedOrders): readonly Row[] => {
  const { current, previous, operations, promotions } = report;
  return [
    ...titleRows('Đơn đặt và khách ghé', report),
    [],
    ['Chỉ số', 'Kỳ này', `Kỳ trước (${dayText(report.previousFrom)} - ${dayText(report.previousTo)})`, 'Thay đổi (%)'],
    ...TOTALS.map(([key, label]): Row => {
      const percent = changePercent(current[key], previous[key]);
      return [label, current[key], previous[key], percent === null ? null : roundOne(percent)];
    }),
    [],
    ['Phễu mua hàng', 'Số lượng'],
    ...funnelOf(report).map(({ label, count }): Row => [label, count]),
    [],
    [
      ...[report.granularity === 'day' ? 'Ngày' : 'Tháng', 'Tiền hàng', 'Đơn đặt', 'Sản phẩm', 'Đơn hủy', 'Khách mua'],
      ...['Tài khoản mới', 'Lượt ghé', 'Lượt xem sản phẩm', 'Lượt thêm vào giỏ'],
      ...['Trước giảm giá', 'Giảm giá', 'Hỗ trợ phí giao'],
    ],
    ...report.series.map((point): Row => [
      ...[dayText(point.key), point.netSalesVnd, point.orders, point.units, point.cancelledOrders, point.buyers],
      ...[point.newCustomers, point.visitors, point.productViews, point.cartAdds],
      ...[point.grossSalesVnd, point.discountVnd, point.shippingDiscountVnd],
    ]),
    [],
    ['Thứ', 'Đơn đặt'],
    ...byWeekday(report, 'orders').map((orders, day): Row => [WEEKDAYS[day] ?? '', orders]),
    [],
    ['Giờ', 'Đơn đặt'],
    ...byHour(report, 'orders').map((orders, hour): Row => [`${hour}h`, orders]),
    ...sliceRows('Giá trị đơn', bandSlices(report.orderValues, priceText)),
    ...sliceRows('Số sản phẩm mỗi đơn', sizeSlices(report.orderSizes)),
    [],
    ['Giảm giá', 'Số tiền'],
    ...discountsOf(report).map(({ label, amountVnd }): Row => [label, amountVnd]),
    [],
    ['Mã đã dùng', 'Số đơn', 'Tiền giảm'],
    ...promotions.codes.map(({ code, orders, discountVnd }): Row => [code ?? 'Mã thành viên', orders, discountVnd]),
    ...sliceRows('Đơn có và không có ưu đãi', [
      { label: 'Có ưu đãi', count: promotions.withDiscount.orders, amountVnd: promotions.withDiscount.netSalesVnd },
      {
        ...{ label: 'Không có ưu đãi', count: promotions.withoutDiscount.orders },
        amountVnd: promotions.withoutDiscount.netSalesVnd,
      },
    ]),
    ...OPERATIONS.flatMap(({ key, title, labels }) => sliceRows(title, named(operations[key], labels))),
    [],
    ['Thời gian xử lý trung bình', 'Giá trị'],
    ['Xác nhận trung bình (giờ)', operations.confirmHoursAverage],
    ['Giao hàng trung bình (ngày)', operations.deliveryDaysAverage],
    ...sliceRows('Thời gian xác nhận', bandSlices(operations.confirmHours, hoursText)),
    ...sliceRows('Thời gian đến khi giao xong', bandSlices(operations.deliveryDays, daysText)),
    [],
    ['Khách tìm gì', 'Số lần'],
    ...report.searches.map(({ query, count }): Row => [query, count]),
  ];
};

const productRows = (title: string, products: readonly RankedProduct[]): Row[] => [
  [],
  [
    ...[title, 'Tồn kho', 'Đã bán', 'Tiền hàng', 'Giá vốn hiện tại', 'Lượt xem'],
    ...['Thêm vào giỏ', 'Yêu thích', 'Bán trong 90 ngày'],
  ],
  ...products.map((product): Row => [
    ...[product.name, product.stock, product.units, product.netSalesVnd, product.costVnd, product.views],
    ...[product.cartAdds, product.wishes, product.soldIn90Days],
  ]),
];

export const productStatisticsRows = (report: ProductStatistics): readonly Row[] => {
  const { profit, stock, recommendations } = report;
  return [
    ...titleRows('Thống kê sản phẩm', report),
    ...productRows('Bán chạy', report.bestSellers),
    ...productRows('Hết hàng, khách vẫn quan tâm', report.toRestock),
    ...productRows('Xem nhiều, chưa bán', report.viewedNotSold),
    ...productRows('Được yêu thích', report.mostWished),
    ...productRows('Mức quan tâm và số bán', report.interest),
    ...sliceRows('Nhóm hàng', named(report.categories)),
    ...sliceRows('Hãng', named(report.brands)),
    ...sliceRows('Tình trạng', named(report.conditions, CONDITIONS)),
    ...sliceRows('Khoảng giá', bandSlices(report.priceBands, priceText)),
    [],
    ['Lãi gộp ước tính theo giá vốn hiện tại', 'Giá trị'],
    ['Tiền hàng có giá vốn', profit.netSalesVnd],
    ['Giá vốn', profit.costVnd],
    ['Lãi gộp', profit.grossProfitVnd],
    ['Sản phẩm có giá vốn', profit.coveredUnits],
    ['Sản phẩm đã bán', profit.units],
    ...sliceRows('Lãi gộp theo nhóm hàng', named(report.categoryProfits), 'Lãi gộp'),
    [],
    ['Gợi ý sản phẩm', 'Số lần'],
    ['Đã hiện', recommendations.impressions],
    ['Được bấm', recommendations.clicks],
    ['Thêm vào giỏ', recommendations.cartAdds],
    [],
    ['Tồn kho hiện tại', 'Giá trị'],
    ['Đang bán', stock.listed],
    ['Còn hàng', stock.inStock],
    ['Hết hàng', stock.outOfStock],
    ['Sản phẩm trong kho', stock.units],
    ['Giá trị theo giá vốn (VND)', stock.valueAtCostVnd],
    ['Hơn 60 ngày chưa bán', stock.slowMovers],
    ...sliceRows('Thời gian từ khi đăng', bandSlices(stock.ageDays, daysText), 'Giá trị theo giá vốn'),
    ...sliceRows('Tồn kho theo nhóm hàng', named(stock.byCategory), 'Giá trị theo giá vốn'),
  ];
};

/** Everything in one file, one report below the other. */
export const allRows = (orders: PlacedOrders, products: ProductStatistics, customers: CustomerStatistics) => [
  ...placedOrderRows(orders),
  [],
  ...productStatisticsRows(products),
  [],
  ...customerRows(customers, customers.customers),
];

/** `customers` are the ones on the screen: a segment, or what a search found. */
export const customerRows = (report: CustomerStatistics, customers: readonly Customer[]): readonly Row[] => [
  ...titleRows('Khách hàng', report),
  [],
  [
    ...['Mã', 'Khách', 'Email', 'Điện thoại', 'Giới tính', 'Đăng ký bằng', 'Phân nhóm', 'Hạng', 'Tỉnh thành'],
    ...['Ngày tạo tài khoản', 'Đơn đã mua', 'Đã chi (VND)', 'Đơn đầu tiên', 'Đơn gần nhất', 'Đơn đã hủy'],
    ...['Yêu cầu trả hàng', 'Đánh giá', 'Yêu thích', 'Chờ hàng về', 'Điểm còn lại', 'Điểm tích lũy'],
    ...['Nguồn đơn đầu', 'Lần ghé cuối', 'Đơn trong kỳ', 'Đã chi trong kỳ (VND)', 'Lượt ghé trong kỳ'],
    ...['Lượt xem trong kỳ', 'Thêm vào giỏ trong kỳ', 'Tìm kiếm trong kỳ', 'Quan tâm trong kỳ'],
  ],
  ...customers.map((customer): Row => [
    ...[customer.userId, customer.name, customer.email, customer.phone, genderText(customer.gender)],
    ...[customer.signup === 'google' ? 'Google' : 'Email'],
    ...[SEGMENTS[customer.segment].label, tierText(customer.tier), customer.province, dateOf(customer.joinedAt)],
    ...[customer.orders, customer.spentVnd, dateOf(customer.firstOrderAt), dateOf(customer.lastOrderAt)],
    ...[customer.cancelledOrders, customer.returns, customer.reviews, customer.wishes, customer.restockAlerts],
    ...[customer.pointsAvailable, customer.pointsLifetime],
    ...[customer.firstSource === null ? null : sourceText(customer.firstSource), dateOf(customer.lastSeenAt)],
    ...[customer.periodOrders, customer.periodSpentVnd, customer.visits, customer.productViews, customer.cartAdds],
    ...[customer.searches, customer.interests.join(', ')],
  ]),
  [],
  ['Điểm thành viên trong kỳ', 'Điểm'],
  ['Tích lũy', report.points.earned],
  ['Đã dùng', report.points.used],
  ...(report.provinces.length > 0
    ? [
        [],
        ['Khu vực đặt hàng', 'Số đơn', 'Tiền hàng (VND)'],
        ...report.provinces.map(({ name, orders, netSalesVnd }): Row => [name ?? 'Chưa rõ', orders, netSalesVnd]),
      ]
    : []),
  [],
  ['Tháng tạo tài khoản', 'Tài khoản', 'Đã mua', 'Mua lại', 'Đã chi (VND)'],
  ...report.cohorts.map(({ month, accounts, buyers, repeatBuyers, spentVnd }): Row => [
    ...[dayText(month), accounts, buyers, repeatBuyers, spentVnd],
  ]),
  [],
  ['Thanh toán bỏ dở', 'Sản phẩm', 'Tổng tiền (VND)', 'Thời gian'],
  ...report.checkouts.abandoned.map(({ name, items, totalVnd, createdAt }): Row => [
    ...[name, items.join(', '), totalVnd, dateOf(createdAt)],
  ]),
];
