import type { operations } from '@mu/api-client';
import { bodyOf } from '../../../lib/api/api-answer';
import type { IPeriod } from '../../../lib/dates/period';
import { shopApi } from '../../../lib/api/shop-api';

export type BusinessReport =
  operations['AdminReportsController_business_v1']['responses'][200]['content']['application/json'];
export type PeriodSummary = BusinessReport['current'];

export const loadBusinessReport = async ({ from, to }: IPeriod): Promise<BusinessReport> =>
  bodyOf(await shopApi.GET('/api/v1/admin/reports/business', { params: { query: { from, to } } }));

/** `DD/MM/YYYY` of a day of the shop's calendar. */
export const dayText = (day: string): string => day.slice(0, 'YYYY-MM-DD'.length).split('-').toReversed().join('/');

/** The axis of a small count has steps between whole numbers, which stay without a word. */
export const countText = (value: number): string => (Number.isInteger(value) ? value.toLocaleString('vi-VN') : '');

/** `null` without anything to compare with. */
export const changePercent = (now: number | null, before: number | null): number | null =>
  now === null || before === null || before === 0 ? null : ((now - before) / Math.abs(before)) * 100;

/** What keeps the profit of the period unknown, in words; missing list prices only hide the price cuts. */
export const gapsOf = ({ quality }: Pick<PeriodSummary, 'quality'>): readonly string[] => {
  const gaps: readonly (readonly [number, string])[] = [
    [quality.missingCostUnits, 'sản phẩm thiếu giá vốn'],
    [quality.unreviewedOrders, 'đơn chưa rà soát chi phí'],
    [quality.missingRestockUnits, 'sản phẩm nhập trả thiếu giá vốn'],
    [quality.missingDeliveryDates, 'đơn thiếu ngày giao, chưa ghi doanh thu'],
    [quality.partnerUnits, 'sản phẩm đối tác chưa quyết toán'],
    [quality.mismatchOrders, 'đơn lệch tổng tiền'],
  ];
  return gaps.filter(([count]) => count > 0).map(([count, text]) => `${count} ${text}`);
};

interface IStep {
  readonly label: string;
  readonly amountVnd: number | null;
  readonly isTotal?: boolean;
}

/** A manual cost still needs review, and partner proceeds may belong to another seller. */
export const grossProfitVnd = (summary: PeriodSummary): number | null =>
  summary.cogsVnd === null || summary.profitVnd === null ? null : summary.netRevenueVnd - summary.cogsVnd;

export const stepsToProfit = (summary: PeriodSummary): readonly IStep[] => [
  { label: 'Tiền hàng trước mã ưu đãi', amountVnd: summary.soldMerchandiseVnd },
  { label: 'Giảm giá đơn và thành viên', amountVnd: -summary.orderDiscountVnd },
  { label: 'Hoàn tiền hàng trong kỳ', amountVnd: -summary.merchandiseRefundVnd },
  { label: 'Phí giao khách trả, sau ưu đãi và hoàn', amountVnd: summary.netShippingVnd },
  { label: 'Doanh thu thuần', amountVnd: summary.netRevenueVnd, isTotal: true },
  { label: 'Giá vốn, trừ hàng đã nhập trả', amountVnd: summary.cogsVnd === null ? null : -summary.cogsVnd },
  { label: 'Lợi nhuận gộp', amountVnd: grossProfitVnd(summary), isTotal: true },
  { label: 'Chi phí đã ghi nhận', amountVnd: -summary.expenseVnd },
  { label: 'Lợi nhuận theo chi phí ghi nhận', amountVnd: summary.profitVnd, isTotal: true },
];

export const benefitsOf = ({ promotions, markdownVnd }: PeriodSummary): readonly IStep[] => [
  { label: 'Giảm thẳng trên sản phẩm', amountVnd: markdownVnd },
  { label: 'Giá và mã thành viên', amountVnd: promotions.memberVnd },
  { label: 'Mã giảm giá', amountVnd: promotions.voucherVnd },
  { label: 'Ưu đãi hạng', amountVnd: promotions.rankVnd },
  { label: 'Giảm giá khác', amountVnd: promotions.unclassifiedVnd },
  { label: 'Hỗ trợ phí giao', amountVnd: promotions.shippingSupportVnd },
  { label: 'Tổng giá trị ưu đãi', amountVnd: promotions.totalVnd, isTotal: true },
];
