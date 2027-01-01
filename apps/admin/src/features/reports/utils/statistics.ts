import type { operations } from '@mu/api-client';
import { formatCompactVnd } from '@mu/ui';
import { bodyOf } from '../../../lib/api/api-answer';
import type { IPeriod } from '../../../lib/dates/period';
import { shopApi } from '../../../lib/api/shop-api';
import { CANCEL_REASON_LABELS, STATUS_LABELS } from '../../orders/utils/order';
import { STATUS_LABELS as RETURN_LABELS } from '../../returns/utils/return';
import { dayText } from './report';

type Answer<Name extends keyof operations> = operations[Name] extends {
  readonly responses: { readonly 200: { readonly content: { readonly 'application/json': infer Body } } };
}
  ? Body
  : never;
export type PlacedOrders = Answer<'AdminReportsController_placedOrders_v1'>;
export type ProductStatistics = Answer<'AdminReportsController_productStatistics_v1'>;
export type CustomerStatistics = Answer<'AdminReportsController_customerStatistics_v1'>;
export type RankedProduct = ProductStatistics['bestSellers'][number];
export type Customer = CustomerStatistics['customers'][number];
export type Segment = Customer['segment'];
export type Slice = PlacedOrders['operations']['statuses'][number];
export type Band = PlacedOrders['orderValues'][number];

const queryOf = ({ from, to }: IPeriod) => ({ params: { query: { from, to } } });
export const loadPlacedOrders = async (period: IPeriod): Promise<PlacedOrders> =>
  bodyOf(await shopApi.GET('/api/v1/admin/reports/placed-orders', queryOf(period)));
export const loadProductStatistics = async (period: IPeriod): Promise<ProductStatistics> =>
  bodyOf(await shopApi.GET('/api/v1/admin/reports/products', queryOf(period)));
export const loadCustomerStatistics = async (period: IPeriod): Promise<CustomerStatistics> =>
  bodyOf(await shopApi.GET('/api/v1/admin/reports/customers', queryOf(period)));

type Labels = Readonly<Record<string, string>>;
const SOURCES: Labels = {
  direct: 'Truy cập trực tiếp',
  counter: 'Tại quầy',
  facebook: 'Facebook',
  google: 'Google',
  tiktok: 'TikTok',
  zalo: 'Zalo',
  newsletter: 'Email',
};
export const sourceText = (source: string): string => SOURCES[source] ?? source;

/** Fewer visits than orders means that most of the visits were not counted. */
export const conversionOf = ({ orders, visitors }: PlacedOrders['current']): number | null =>
  visitors < orders ? null : shareOf(orders, visitors);

/** The lists about how the orders of a period were handled. */
export const OPERATIONS: readonly {
  readonly key: Exclude<keyof PlacedOrders['operations'], `${string}Average` | 'confirmHours' | 'deliveryDays'>;
  readonly title: string;
  readonly labels: Labels;
}[] = [
  { key: 'statuses', title: 'Trạng thái đơn', labels: STATUS_LABELS },
  { key: 'paymentStatuses', title: 'Thanh toán', labels: { PENDING: 'Chưa thanh toán', PAID: 'Đã thanh toán' } },
  {
    key: 'paymentPlans',
    title: 'Cách thanh toán',
    labels: { full: 'Trả đủ trước', deposit: 'Đặt cọc', counter: 'Tại quầy', other: 'Chưa ghi nhận' },
  },
  {
    key: 'fulfillmentMethods',
    title: 'Cách nhận hàng',
    labels: { COURIER_COD: 'Giao tận nơi', DIRECT_MEETING: 'Giao dịch trực tiếp', OTHER: 'Chưa ghi nhận' },
  },
  {
    key: 'shippingPayers',
    title: 'Người trả phí giao',
    labels: { shop: 'Cửa hàng', customer: 'Khách', none: 'Không có phí giao' },
  },
  { key: 'channels', title: 'Nơi đặt', labels: { web: 'Website', counter: 'Nhân viên tạo' } },
  { key: 'sources', title: 'Nguồn khách', labels: SOURCES },
  { key: 'cancelReasons', title: 'Lý do hủy', labels: CANCEL_REASON_LABELS },
  { key: 'returnStatuses', title: 'Yêu cầu trả hàng', labels: RETURN_LABELS },
];

export const CONDITIONS: Labels = {
  ...{ new: 'Hàng mới', preowned: 'Đã qua sử dụng', incomplete: 'Thiếu phụ kiện', defective: 'Có lỗi' },
};

export const named = (slices: readonly Slice[], labels: Labels = {}): Slice[] =>
  slices.map((slice) => ({ ...slice, label: labels[slice.label] ?? (slice.label || 'Khác') }));

/** The lower edge belongs to the band and the upper one to the next. */
const bandText = ({ from, to }: Band, textOf: (edge: number) => string): string => {
  if (to === null) return `Từ ${textOf(from)}`;
  return from === 0 ? `Dưới ${textOf(to)}` : `${textOf(from)} đến dưới ${textOf(to)}`;
};
export const bandSlices = (bands: readonly Band[], textOf: (edge: number) => string): Slice[] =>
  bands.map((band) => ({ label: bandText(band, textOf), count: band.count, amountVnd: band.amountVnd }));
export const sizeSlices = (bands: readonly Band[]): Slice[] =>
  bands.map(({ from, to, count, amountVnd }) => ({
    ...{ label: to === null ? `Từ ${from} sản phẩm` : `${from} sản phẩm`, count, amountVnd },
  }));
export const priceText = (amountVnd: number): string => formatCompactVnd(amountVnd);
export const hoursText = (hours: number): string => `${hours} giờ`;
export const daysText = (days: number): string => `${days} ngày`;

/** `DD/MM` of a day, `MM/YYYY` of a month. */
export const pointText = (key: string): string =>
  key.length === 'YYYY-MM'.length ? dayText(key) : dayText(key).slice(0, 'DD/MM'.length);

export const WEEKDAYS = ['Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy', 'Chủ nhật'] as const;
const HOURS = Array.from({ length: 24 }, (_, hour) => hour);

/** For each weekday the orders of its 24 hours. */
export const ordersByWeekdayAndHour = ({ hours }: Pick<PlacedOrders, 'hours'>): number[][] =>
  WEEKDAYS.map((_, day) =>
    HOURS.map((of) => hours.find(({ weekday, hour }) => weekday === day && hour === of)?.orders ?? 0),
  );
type HourMeasure = 'orders' | 'netSalesVnd';
export const byWeekday = ({ hours }: Pick<PlacedOrders, 'hours'>, measure: HourMeasure): number[] =>
  WEEKDAYS.map((_, day) => hours.reduce((sum, row) => sum + (row.weekday === day ? row[measure] : 0), 0));
export const byHour = ({ hours }: Pick<PlacedOrders, 'hours'>, measure: HourMeasure): number[] =>
  HOURS.map((of) => hours.reduce((sum, row) => sum + (row.hour === of ? row[measure] : 0), 0));

/** With one decimal; `null` of nothing. */
export const shareOf = (part: number, whole: number): number | null =>
  whole === 0 ? null : Math.round((part / whole) * 1000) / 10;
export const percentText = (percent: number | null): string =>
  percent === null ? '—' : `${percent.toLocaleString('vi-VN')}%`;

export const funnelOf = ({ funnel }: Pick<PlacedOrders, 'funnel'>) => [
  { label: 'Lượt ghé cửa hàng', count: funnel.visitors },
  { label: 'Lượt xem sản phẩm', count: funnel.productViewers },
  { label: 'Lượt thêm vào giỏ', count: funnel.cartSessions },
  { label: 'Khách vào thanh toán', count: funnel.checkouts },
  { label: 'Đơn đặt', count: funnel.orders },
  { label: 'Đơn đã giao', count: funnel.deliveredOrders },
];

export const discountsOf = ({ promotions }: Pick<PlacedOrders, 'promotions'>) => [
  { label: 'Giá và mã thành viên', amountVnd: promotions.memberVnd },
  { label: 'Mã giảm giá', amountVnd: promotions.voucherVnd },
  { label: 'Ưu đãi hạng', amountVnd: promotions.rankVnd },
  { label: 'Giảm giá khác', amountVnd: promotions.unclassifiedVnd },
  { label: 'Hỗ trợ phí giao', amountVnd: promotions.shippingVnd },
];

export const SEGMENTS: Readonly<Record<Segment, { readonly label: string; readonly hint: string }>> = {
  new: { label: 'Khách mới', hint: 'Mua đơn đầu tiên trong kỳ' },
  active: { label: 'Đang mua', hint: 'Có đơn trong 90 ngày gần nhất' },
  at_risk: { label: 'Có nguy cơ rời', hint: '91 đến 180 ngày chưa mua lại' },
  lapsed: { label: 'Lâu không mua', hint: 'Hơn 180 ngày chưa mua lại' },
  browsing: { label: 'Chưa mua, đang xem', hint: 'Có ghé cửa hàng trong 30 ngày' },
  dormant: { label: 'Chưa mua, im lặng', hint: 'Hơn 30 ngày không ghé' },
};

export const isSegment = (value: string | null): value is Segment => value !== null && Object.hasOwn(SEGMENTS, value);

export const customersBySegment = (customers: readonly Customer[]) =>
  (Object.keys(SEGMENTS) as Segment[]).map((segment) => {
    const members = customers.filter((customer) => customer.segment === segment);
    return {
      segment,
      ...{ label: SEGMENTS[segment].label, hint: SEGMENTS[segment].hint, count: members.length },
      amountVnd: members.reduce((sum, { spentVnd }) => sum + spentVnd, 0),
    };
  });

/** By name, address, phone or province, whatever the accents. */
export const findCustomers = (
  customers: readonly Customer[],
  { segment, words }: { readonly segment: Segment | null; readonly words: string },
): Customer[] => {
  const plain = (text: string) => text.normalize('NFD').replaceAll(/\p{M}/gu, '').replaceAll(/đ/gi, 'd').toLowerCase();
  const wanted = plain(words.trim());
  return customers.filter(
    (customer) =>
      (segment === null || customer.segment === segment) &&
      plain([customer.name, customer.email, customer.phone, customer.province].join(' ')).includes(wanted),
  );
};
