import { downloadWorkbook, type CellValue, type SheetSpec } from '@/shared/client/utils/workbook';
import { changePercent, sharePercent, type AnalyticsReport, type Slice } from '@/shared/analytics';

const dmy = (day: string) => `${day.slice(8, 10)}/${day.slice(5, 7)}/${day.slice(0, 4)}`;
const round1 = (value: number | null) => (value === null ? null : Math.round(value * 10) / 10);

// The statistics page as an Excel workbook: a summary sheet against the previous period, then one sheet per subject.
// `label` turns stored codes (COURIER_COD, deposit, member...) into the words the page shows.
export function exportAnalytics(report: AnalyticsReport, label: (value: string) => string) {
  const c = report.current,
    p = report.previous;
  const subtitle = `Kỳ ${dmy(report.from)} – ${dmy(report.to)} · so với ${dmy(report.previousFrom)} – ${dmy(
    report.previousTo,
  )} · tạo lúc ${new Date(report.generatedAt).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}`;
  const kpi = (name: string, now: number | null, before: number | null, format: 'vnd' | 'int') => ({
    row: [name, now, before, round1(changePercent(now, before))] as CellValue[],
    format,
  });
  const kpis = [
    kpi('Doanh thu thuần', c.netSalesVnd, p.netSalesVnd, 'vnd'),
    kpi('Tiền hàng theo giá niêm yết', c.grossSalesVnd, p.grossSalesVnd, 'vnd'),
    kpi('Giảm giá trên đơn', c.discountVnd, p.discountVnd, 'vnd'),
    kpi('Hỗ trợ phí giao', c.shippingDiscountVnd, p.shippingDiscountVnd, 'vnd'),
    kpi('Đơn đặt (không tính huỷ)', c.orders, p.orders, 'int'),
    kpi('Sản phẩm bán ra', c.units, p.units, 'int'),
    kpi('Giá trị đơn trung bình', c.aovVnd, p.aovVnd, 'vnd'),
    kpi('Đơn đã giao', c.deliveredOrders, p.deliveredOrders, 'int'),
    kpi('Sản phẩm đã giao', c.deliveredUnits, p.deliveredUnits, 'int'),
    kpi('Tiền hàng đã giao', c.deliveredSalesVnd, p.deliveredSalesVnd, 'vnd'),
    kpi('Đơn huỷ', c.cancelledOrders, p.cancelledOrders, 'int'),
    kpi('Khách mua', c.buyers, p.buyers, 'int'),
    kpi('Khách quay lại', c.returningBuyers, p.returningBuyers, 'int'),
    kpi('Tài khoản mới', c.newCustomers, p.newCustomers, 'int'),
    kpi('Lượt ghé shop', c.visitors, p.visitors, 'int'),
    kpi('Lượt xem mẫu', c.productViews, p.productViews, 'int'),
    kpi('Đánh giá mới', c.reviews, p.reviews, 'int'),
  ];
  const profit = report.products.profit;
  // A percent in a money column: written as text.
  const margin = profit.netSalesVnd ? sharePercent(profit.grossProfitVnd, profit.netSalesVnd) : null;
  const slices = (rows: Slice[], name: string, money = true): SheetSpec['tables'][number] => {
    const total = rows.reduce((sum, row) => sum + (money ? (row.amountVnd ?? 0) : row.value), 0);
    return {
      title: name,
      columns: [
        { header: 'Nhóm', width: 34 },
        { header: 'Số lượng', format: 'int' },
        { header: 'Doanh thu thuần', format: 'vnd', width: 18 },
        { header: 'Tỉ trọng', format: 'pct' },
      ],
      rows: rows.map((row) => [
        label(row.label),
        row.value,
        row.amountVnd ?? null,
        sharePercent(money ? (row.amountVnd ?? 0) : row.value, total),
      ]),
    };
  };
  const products = (rows: AnalyticsReport['products']['topBySales'], sold: boolean) =>
    rows.map((row) =>
      sold
        ? [
            row.name,
            row.units,
            row.netSalesVnd,
            row.costVnd ?? null,
            row.costVnd === null || row.costVnd === undefined ? null : row.netSalesVnd - row.costVnd,
            row.views,
            row.cartAdds,
            row.wishlists ?? 0,
          ]
        : [row.name, row.stock ?? 0, row.views, row.cartAdds, row.wishlists ?? 0, row.sold90d ?? null],
    );

  const sheets: SheetSpec[] = [
    {
      name: 'Tổng quan',
      title: 'Báo cáo bán hàng – Model Universe',
      subtitle,
      tables: [
        ...(['vnd', 'int'] as const).map((format) => ({
          title: format === 'vnd' ? 'Tiền (₫)' : 'Số lượng',
          columns: [
            { header: 'Chỉ số', width: 32 },
            { header: 'Kỳ này', format, width: 18 },
            { header: 'Kỳ trước', format, width: 18 },
            { header: 'Thay đổi (%)', format: 'pct' as const, width: 14 },
          ],
          rows: kpis.filter((item) => item.format === format).map((item) => item.row),
        })),
        {
          title: 'Lãi gộp ước tính (theo giá nhập hiện tại)',
          columns: [
            { header: 'Chỉ số', width: 32 },
            { header: 'Giá trị', format: 'vnd', width: 18 },
          ],
          rows: [
            ['Doanh thu của mẫu có giá nhập', profit.netSalesVnd],
            ['Giá nhập', profit.costVnd],
            ['Lãi gộp ước tính', profit.grossProfitVnd],
            ['Biên lãi gộp', margin === null ? '—' : `${margin.toLocaleString('vi-VN')}%`],
            ['Sản phẩm có giá nhập', `${profit.coveredUnits}/${profit.units}`],
          ],
        },
        {
          title: 'Phễu mua hàng',
          columns: [
            { header: 'Bước', width: 32 },
            { header: 'Số lượng', format: 'int', width: 18 },
            { header: 'So với bước trước (%)', format: 'pct', width: 18 },
          ],
          rows: (
            [
              ['Ghé shop', report.funnel.visitors],
              ['Xem mẫu', report.funnel.productViewers],
              ['Thêm vào giỏ', report.funnel.cartSessions],
              ['Tới bước thanh toán', report.funnel.checkouts],
              ['Đặt hàng', report.funnel.orders],
              ['Đã giao', report.funnel.delivered],
            ] as [string, number][]
          ).map(([name, value], index, all) => [
            name,
            value,
            index && all[index - 1][1] && value <= all[index - 1][1] ? sharePercent(value, all[index - 1][1]) : null,
          ]),
        },
      ],
    },
    {
      name: report.granularity === 'day' ? 'Theo ngày' : 'Theo tháng',
      title: `Doanh thu theo ${report.granularity === 'day' ? 'ngày' : 'tháng'}`,
      subtitle,
      tables: [
        {
          columns: [
            { header: report.granularity === 'day' ? 'Ngày' : 'Tháng', width: 14 },
            { header: 'Doanh thu thuần', format: 'vnd', width: 18 },
            { header: 'Đơn', format: 'int' },
            { header: 'Sản phẩm', format: 'int' },
            { header: 'Lượt ghé', format: 'int' },
          ],
          rows: report.series.map((point) => [
            point.key.length === 10 ? dmy(point.key) : `${point.key.slice(5)}/${point.key.slice(0, 4)}`,
            point.netSalesVnd,
            point.orders,
            point.units,
            point.visitors,
          ]),
          total: [
            'Tổng',
            report.series.reduce((sum, point) => sum + point.netSalesVnd, 0),
            report.series.reduce((sum, point) => sum + point.orders, 0),
            report.series.reduce((sum, point) => sum + point.units, 0),
            report.series.reduce((sum, point) => sum + point.visitors, 0),
          ],
        },
      ],
    },
    {
      name: 'Sản phẩm',
      title: 'Sản phẩm',
      subtitle,
      tables: [
        {
          title: 'Mẫu bán chạy',
          columns: [
            { header: 'Mẫu', width: 48 },
            { header: 'Đã bán', format: 'int' },
            { header: 'Doanh thu thuần', format: 'vnd', width: 18 },
            { header: 'Giá nhập', format: 'vnd', width: 16 },
            { header: 'Lãi gộp ước tính', format: 'vnd', width: 18 },
            { header: 'Lượt xem', format: 'int' },
            { header: 'Thêm giỏ', format: 'int' },
            { header: 'Thả tim', format: 'int' },
          ],
          rows: products(report.products.topBySales, true),
        },
        {
          title: 'Hết hàng nhưng khách vẫn quan tâm – nên nhập lại',
          columns: [
            { header: 'Mẫu', width: 48 },
            { header: 'Tồn kho', format: 'int' },
            { header: 'Lượt xem', format: 'int' },
            { header: 'Thêm giỏ', format: 'int' },
            { header: 'Thả tim', format: 'int' },
            { header: 'Đã bán 90 ngày', format: 'int' },
          ],
          rows: products(report.products.restock, false),
        },
        {
          title: 'Được xem nhiều nhưng chưa bán (còn hàng)',
          columns: [
            { header: 'Mẫu', width: 48 },
            { header: 'Tồn kho', format: 'int' },
            { header: 'Lượt xem', format: 'int' },
            { header: 'Thêm giỏ', format: 'int' },
            { header: 'Thả tim', format: 'int' },
          ],
          rows: products(report.products.viewedNotSold, false).map((row) => row.slice(0, 5)),
        },
        slices(report.products.categories, 'Theo nhóm sản phẩm'),
        slices(report.products.brands, 'Theo thương hiệu'),
        slices(report.products.priceBands, 'Theo khoảng giá'),
        slices(report.products.conditions, 'Theo tình trạng'),
        {
          title: 'Tồn kho hiện tại',
          columns: [
            { header: 'Chỉ số', width: 32 },
            { header: 'Giá trị', format: 'int', width: 18 },
          ],
          rows: [
            ['Mẫu đang bán', report.products.stock.listed],
            ['Còn hàng', report.products.stock.inStock],
            ['Hết hàng', report.products.stock.outOfStock],
            ['Số chiếc tồn', report.products.stock.units],
            ['Mẫu tồn lâu (> 60 ngày chưa bán)', report.products.stock.slowMovers],
          ],
          total: ['Vốn tồn kho (₫)', report.products.stock.valueAtCostVnd],
        },
      ],
    },
    {
      name: 'Khách hàng',
      title: 'Khách hàng',
      subtitle,
      tables: [
        {
          title: 'Khách mua nhiều nhất',
          columns: [
            { header: 'Khách', width: 32 },
            { header: 'Số đơn', format: 'int' },
            { header: 'Đã mua', format: 'vnd', width: 18 },
          ],
          rows: report.customers.top.map((row) => [row.name, row.orders, row.spentVnd]),
        },
        {
          title: 'Thanh toán bỏ dở – nên nhắn lại cho khách',
          columns: [
            { header: 'Khách', width: 28 },
            { header: 'Mẫu trong giỏ', width: 48 },
            { header: 'Giá trị', format: 'vnd', width: 16 },
            { header: 'Lúc', format: 'datetime', width: 18 },
            { header: 'Trạng thái', width: 14 },
          ],
          rows: report.customers.checkouts.recent.map((row) => [
            row.name,
            row.items,
            row.totalVnd,
            row.at,
            row.status === 'EXPIRED' ? 'Hết hạn' : 'Khách huỷ',
          ]),
        },
        slices(report.customers.provinces, 'Khu vực đặt hàng'),
      ],
    },
    {
      name: 'Khuyến mãi',
      title: 'Khuyến mãi',
      subtitle,
      tables: [
        {
          title: 'Giảm giá đến từ đâu',
          columns: [
            { header: 'Loại', width: 32 },
            { header: 'Số tiền', format: 'vnd', width: 18 },
          ],
          rows: report.promotions.breakdown.map((row) => [label(row.label), row.value]),
        },
        {
          title: 'Mã được dùng',
          columns: [
            { header: 'Mã', width: 32 },
            { header: 'Số đơn', format: 'int' },
            { header: 'Đã giảm', format: 'vnd', width: 18 },
          ],
          rows: report.promotions.codes.map((row) => [row.code, row.orders, row.discountVnd]),
        },
      ],
    },
    {
      name: 'Vận hành',
      title: 'Vận hành',
      subtitle,
      tables: [
        {
          title: 'Thời gian xử lý',
          columns: [
            { header: 'Chỉ số', width: 32 },
            { header: 'Giá trị', format: 'decimal', width: 18 },
          ],
          rows: [
            ['Xác nhận đơn trung bình (giờ)', report.operations.confirmHoursAverage],
            ['Tới tay khách trung bình (ngày)', report.operations.deliveryDaysAverage],
            ['Yêu cầu đổi trả', report.operations.returns],
          ],
        },
        slices(report.operations.fulfillment, 'Cách nhận hàng'),
        slices(report.operations.paymentPlans, 'Cách thanh toán'),
        slices(report.operations.channels, 'Kênh bán'),
        slices(report.operations.sources, 'Nguồn khách', false),
        slices(report.operations.cancelReasons, 'Lý do huỷ', false),
        {
          title: 'Khách tìm gì nhiều nhất',
          columns: [
            { header: 'Từ khoá', width: 32 },
            { header: 'Lượt tìm', format: 'int' },
          ],
          rows: report.searches.map((row) => [row.query, row.count]),
        },
      ],
    },
  ];
  return downloadWorkbook(`bao-cao-ban-hang_${report.from}_${report.to}`, sheets);
}
