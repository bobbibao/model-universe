import { formatDate } from '@mu/ui';
import { roundOne } from '../../../lib/utils/percent';
import { CATEGORY_LABELS } from '../../finance/utils/cost';
import {
  benefitsOf,
  type BusinessReport,
  changePercent,
  dayText,
  gapsOf,
  grossProfitVnd,
  stepsToProfit,
} from './report';

type Row = readonly (string | number | null)[];

const compared = (label: string, now: number | null, before: number | null): Row => {
  const percent = changePercent(now, before);
  return [label, now, before, percent === null ? null : roundOne(percent)];
};

/** The report as rows of a spreadsheet. An empty cell is a figure nobody can know yet. */
export const reportRows = (report: BusinessReport): readonly Row[] => {
  const { current, previous, series, stock } = report;
  return [
    ['Báo cáo kinh doanh', `${dayText(report.from)} - ${dayText(report.to)}`],
    [],
    ['Chỉ số', 'Kỳ này', `Kỳ trước (${dayText(report.previousFrom)} - ${dayText(report.previousTo)})`, 'Thay đổi (%)'],
    compared('Doanh thu thuần', current.netRevenueVnd, previous.netRevenueVnd),
    compared('Tiền thu ròng đã xác nhận', current.verifiedCashNetVnd, previous.verifiedCashNetVnd),
    compared('Giá vốn', current.cogsVnd, previous.cogsVnd),
    compared('Lợi nhuận gộp', grossProfitVnd(current), grossProfitVnd(previous)),
    compared('Chi phí đã ghi nhận', current.expenseVnd, previous.expenseVnd),
    compared('Lợi nhuận theo chi phí ghi nhận', current.profitVnd, previous.profitVnd),
    compared('Giá trị đơn trung bình', current.aovVnd, previous.aovVnd),
    compared('Đơn đã giao', current.orders, previous.orders),
    compared('Sản phẩm đã giao', current.soldUnits, previous.soldUnits),
    compared('Đơn tạo trong kỳ đã hủy', current.cancelledOrders, previous.cancelledOrders),
    compared('Đơn phát sinh hoàn tiền', current.refundedOrders, previous.refundedOrders),
    [],
    ['Từ hàng bán đến lợi nhuận', 'Số tiền'],
    ...stepsToProfit(current).map(({ label, amountVnd }): Row => [label, amountVnd]),
    [],
    ['Ưu đãi đã dùng', 'Số tiền'],
    ...benefitsOf(current).map(({ label, amountVnd }): Row => [label, amountVnd]),
    ['Shop tài trợ (xác nhận từ snapshot)', current.promotions.confirmedShopFundedVnd],
    [],
    ['Chi phí', 'Số tiền'],
    ...current.expenseGroups.map(({ category, amountVnd }): Row => [CATEGORY_LABELS[category], amountVnd]),
    [],
    [report.granularity === 'day' ? 'Ngày' : 'Từ ngày', 'Doanh thu thuần', 'Tiền thu ròng', 'Chi phí', 'Lợi nhuận'],
    ...series.map(({ date, netRevenueVnd, verifiedCashNetVnd, expenseVnd, profitVnd }): Row => [
      ...[dayText(date), netRevenueVnd, verifiedCashNetVnd, expenseVnd, profitVnd],
    ]),
    [],
    ['Mô hình bán chạy', 'Số lượng', 'Tiền hàng'],
    ...current.topProductsByRevenue.map(({ name, quantity, merchandiseVnd }): Row => [name, quantity, merchandiseVnd]),
    [],
    ['Tồn kho hiện tại', 'Số lượng'],
    ['Sản phẩm trong kho', stock.units],
    ['Giá trị tham chiếu (VND)', stock.referenceValueVnd],
    ['Sản phẩm thiếu giá vốn', stock.uncostedUnits],
    ['Sản phẩm chưa có ngày nhập', stock.undatedUnits],
    ...(stock.aging.length > 0
      ? [
          [],
          ['Lâu chưa nhập thêm', 'Tồn kho', 'Lần nhập gần nhất'],
          ...stock.aging.map(({ name, stock: units, lastReceivedAt }): Row => [
            ...[name, units, formatDate(lastReceivedAt)],
          ]),
        ]
      : []),
    [],
    ['Cần đối soát'],
    ...gapsOf(current).map((gap): Row => [gap]),
  ];
};
