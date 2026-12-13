import { downloadWorkbook, type CellValue, type SheetSpec } from '@/shared/client/utils/workbook';
import { categoryLabels, type Report } from './api';

const dmy = (day: string) => `${day.slice(8, 10)}/${day.slice(5, 7)}/${day.slice(0, 4)}`;
const change = (now: number | null, before: number | null) =>
  now === null || before === null || before === 0 ? null : Math.round(((now - before) / Math.abs(before)) * 1000) / 10;

// The finance report (dashboard and Chi phí & đối soát) as an Excel workbook: figures against the previous period, the
// bridge from goods sold to profit, the trend, best sellers, costs, benefits, stock and what still needs reconciling.
export function exportFinance(report: Report) {
  const c = report.current,
    p = report.previous,
    q = c.quality;
  const subtitle = `Kỳ ${dmy(report.from)} – ${dmy(report.to)} · so với ${dmy(report.previousFrom)} – ${dmy(
    report.previousTo,
  )} · tạo lúc ${new Date(report.generatedAt).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}`;
  const row = (name: string, now: number | null, before: number | null): CellValue[] => [
    name,
    now ?? 'Chưa đủ dữ liệu',
    before ?? 'Chưa đủ dữ liệu',
    change(now, before),
  ];
  const sheets: SheetSpec[] = [
    {
      name: 'Tổng quan',
      title: 'Báo cáo tài chính – Model Universe',
      subtitle,
      tables: [
        {
          title: 'Tiền (₫)',
          columns: [
            { header: 'Chỉ số', width: 36 },
            { header: 'Kỳ này', format: 'vnd', width: 18 },
            { header: 'Kỳ trước', format: 'vnd', width: 18 },
            { header: 'Thay đổi (%)', format: 'pct', width: 14 },
          ],
          rows: [
            row('Doanh thu thuần', c.netRevenueVnd, p.netRevenueVnd),
            row('Tiền thu ròng đã xác nhận', c.verifiedCashNetVnd, p.verifiedCashNetVnd),
            row('Giá vốn đã đối soát', c.cogsVnd, p.cogsVnd),
            row('Chi phí đã ghi nhận', c.expenseVnd, p.expenseVnd),
            row('Lợi nhuận theo chi phí ghi nhận', c.profitVnd, p.profitVnd),
            row('Giá trị đơn trung bình', c.aovVnd, p.aovVnd),
          ],
        },
        {
          title: 'Số lượng',
          columns: [
            { header: 'Chỉ số', width: 36 },
            { header: 'Kỳ này', format: 'int', width: 18 },
            { header: 'Kỳ trước', format: 'int', width: 18 },
            { header: 'Thay đổi (%)', format: 'pct', width: 14 },
          ],
          rows: [
            row('Đơn đã giao', c.orders, p.orders),
            row('Sản phẩm đã giao', c.soldUnits, p.soldUnits),
            row('Đơn tạo trong kỳ đã huỷ', c.cancelledOrders, p.cancelledOrders),
            row('Đơn phát sinh hoàn tiền', c.refundedOrders, p.refundedOrders),
          ],
        },
        {
          title: 'Từ hàng bán đến lợi nhuận',
          columns: [
            { header: 'Khoản', width: 36 },
            { header: 'Số tiền', format: 'vnd', width: 18 },
          ],
          rows: [
            ['Tiền hàng trước voucher', c.soldMerchandiseVnd],
            ['Giảm giá đơn / thành viên', -c.orderDiscountVnd],
            ['Hoàn tiền hàng trong kỳ', -c.merchandiseRefundVnd],
            ['Phí ship thu khách, sau ưu đãi / hoàn', c.netShippingVnd],
            ['Doanh thu thuần', c.netRevenueVnd],
            ['Giá vốn, trừ hàng đã nhập trả', c.cogsVnd === null ? 'Chưa đủ dữ liệu' : -c.cogsVnd],
            ['Chi phí đã ghi nhận', -c.expenseVnd],
          ],
          total: ['Lợi nhuận theo chi phí ghi nhận', c.profitVnd === null ? 'Chưa đủ dữ liệu' : c.profitVnd],
        },
      ],
    },
    {
      name: report.granularity === 'day' ? 'Theo ngày' : 'Theo tháng',
      title: `Diễn biến theo ${report.granularity === 'day' ? 'ngày' : 'tháng'}`,
      subtitle,
      tables: [
        {
          columns: [
            { header: report.granularity === 'day' ? 'Ngày' : 'Từ ngày', width: 14 },
            { header: 'Doanh thu thuần', format: 'vnd', width: 18 },
            { header: 'Tiền thu ròng', format: 'vnd', width: 18 },
            { header: 'Chi phí', format: 'vnd', width: 16 },
            { header: 'Lợi nhuận', format: 'vnd', width: 16 },
          ],
          rows: report.series.map((point) => [
            dmy(point.date),
            point.netRevenueVnd,
            point.verifiedCashNetVnd,
            point.expenseVnd,
            point.profitVnd,
          ]),
          total: [
            'Tổng',
            report.series.reduce((sum, point) => sum + point.netRevenueVnd, 0),
            report.series.reduce((sum, point) => sum + point.verifiedCashNetVnd, 0),
            report.series.reduce((sum, point) => sum + point.expenseVnd, 0),
            null,
          ],
        },
      ],
    },
    {
      name: 'Bán chạy',
      title: 'Mô hình bán chạy (đơn đã giao)',
      subtitle,
      tables: [
        {
          columns: [
            { header: 'Mẫu', width: 52 },
            { header: 'Số lượng', format: 'int' },
            { header: 'Tiền hàng', format: 'vnd', width: 18 },
          ],
          rows: c.topProductsByRevenue.map((item) => [item.name, item.quantity, item.merchandiseVnd]),
        },
      ],
    },
    {
      name: 'Chi phí & ưu đãi',
      title: 'Chi phí và ưu đãi',
      subtitle,
      tables: [
        {
          title: 'Cơ cấu chi phí',
          columns: [
            { header: 'Nhóm', width: 36 },
            { header: 'Số tiền', format: 'vnd', width: 18 },
          ],
          rows: c.expenseGroups.map((group) => [categoryLabels[group.category], group.amountVnd]),
          total: ['Tổng chi phí', c.expenseVnd],
        },
        {
          title: 'Ưu đãi đã dùng (đơn đã giao)',
          columns: [
            { header: 'Loại', width: 36 },
            { header: 'Số tiền', format: 'vnd', width: 18 },
          ],
          rows: [
            ['Giá / mã thành viên', c.promotions.memberVnd],
            ['Mã giảm giá', c.promotions.voucherVnd],
            ['Ưu đãi hạng', c.promotions.rankVnd],
            ['Giảm giá khác', c.promotions.unclassifiedVnd],
            ['Hỗ trợ phí giao', c.promotions.shippingSupportVnd],
            ['Shop tài trợ (xác nhận từ snapshot)', c.promotions.confirmedShopFundedVnd],
          ],
          total: ['Tổng giá trị ưu đãi', c.promotions.totalVnd ?? 'Chưa đủ dữ liệu'],
        },
      ],
    },
    {
      name: 'Tồn kho',
      title: 'Vốn đang nằm trong kho (hiện tại)',
      subtitle,
      tables: [
        {
          columns: [
            { header: 'Chỉ số', width: 36 },
            { header: 'Giá trị', format: 'int', width: 18 },
          ],
          rows: [
            ['Sản phẩm trong kho', report.inventory.units],
            ['Sản phẩm thiếu giá vốn', report.inventory.uncostedUnits],
            ['Sản phẩm chưa có ngày nhập xác nhận', report.inventory.undatedUnits],
          ],
          total: ['Giá trị tham chiếu (₫)', report.inventory.referenceValueVnd],
        },
        {
          title: 'Lâu chưa nhập bổ sung (trên 90 ngày)',
          columns: [
            { header: 'Mẫu', width: 52 },
            { header: 'Tồn', format: 'int' },
            { header: 'Lần nhập gần nhất', width: 18 },
          ],
          rows: report.inventory.aging.map((item) => [item.name, item.stock, dmy(item.lastReceiptAt.slice(0, 10))]),
        },
        {
          title: 'Cần đối soát',
          columns: [
            { header: 'Việc', width: 52 },
            { header: 'Số lượng', format: 'int' },
          ],
          rows: [
            ['Sản phẩm thiếu giá vốn', q.missingCostUnits],
            ['Đơn chưa rà soát chi phí', q.unreviewedOrders],
            ['Sản phẩm nhập trả thiếu giá vốn', q.missingRestockUnits],
            ['Đơn thiếu ngày giao', q.missingDeliveryDates],
            ['Sản phẩm đối tác chưa quyết toán', q.partnerUnits],
            ['Đơn lệch tổng tiền', q.mismatchOrders],
          ],
        },
      ],
    },
  ];
  return downloadWorkbook(`bao-cao-tai-chinh_${report.from}_${report.to}`, sheets);
}
