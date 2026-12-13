import { downloadWorkbook, type CellValue, type SheetSpec } from '@/shared/client/utils/workbook';
import { changePercent, sharePercent, type AnalyticsReport, type Slice } from '@/shared/analytics';
import { deriveCustomers, segmentLabel, tierLabel } from './customerInsights';
import { previousName } from './parts';

const WEEKDAYS = ['Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy', 'Chủ nhật'];
const dmy = (day: string) => `${day.slice(8, 10)}/${day.slice(5, 7)}/${day.slice(0, 4)}`;
const round1 = (value: number | null) => (value === null ? null : Math.round(value * 10) / 10);

// The statistics page as an Excel workbook: a summary sheet against the previous period, then one sheet per subject.
// `label` turns stored codes (COURIER_COD, deposit, member...) into the words the page shows.
export function exportAnalytics(report: AnalyticsReport, label: (value: string) => string) {
  const c = report.current,
    p = report.previous;
  const compared = previousName(report.days);
  const capitalized = compared.charAt(0).toUpperCase() + compared.slice(1);
  const subtitle = `Từ ${dmy(report.from)} đến ${dmy(report.to)} · so sánh với ${compared} (${dmy(report.previousFrom)} – ${dmy(
    report.previousTo,
  )}) · tạo lúc ${new Date(report.generatedAt).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}`;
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
  const crm = deriveCustomers(report);
  // Customer groups: how many people and what they have spent in all.
  const people = (rows: Slice[], name: string): SheetSpec['tables'][number] => {
    const total = rows.reduce((sum, row) => sum + row.value, 0);
    return {
      title: name,
      columns: [
        { header: 'Nhóm', width: 34 },
        { header: 'Số khách', format: 'int' },
        { header: 'Tỉ trọng (%)', format: 'pct' },
        { header: 'Tổng đã chi', format: 'vnd', width: 18 },
      ],
      rows: rows.map((row) => [row.label, row.value, sharePercent(row.value, total), row.amountVnd ?? null]),
    };
  };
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
            { header: 'Thời gian đã chọn', format, width: 18 },
            { header: capitalized, format, width: 18 },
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
            { header: 'Giá niêm yết', format: 'vnd', width: 18 },
            { header: 'Giảm giá', format: 'vnd', width: 16 },
            { header: 'Hỗ trợ phí giao', format: 'vnd', width: 16 },
            { header: 'Đơn huỷ', format: 'int' },
            { header: 'Khách mua', format: 'int' },
            { header: 'Lượt xem mẫu', format: 'int' },
            { header: 'Thêm giỏ', format: 'int' },
            { header: 'Tài khoản mới', format: 'int' },
            { header: 'Doanh thu luỹ kế', format: 'vnd', width: 18 },
          ],
          rows: report.series.map((point, index) => [
            point.key.length === 10 ? dmy(point.key) : `${point.key.slice(5)}/${point.key.slice(0, 4)}`,
            point.netSalesVnd,
            point.orders,
            point.units,
            point.visitors,
            point.grossSalesVnd,
            point.discountVnd,
            point.shippingDiscountVnd,
            point.cancelledOrders,
            point.buyers,
            point.productViews,
            point.cartAdds,
            point.newAccounts,
            report.series.slice(0, index + 1).reduce((sum, item) => sum + item.netSalesVnd, 0),
          ]),
          total: [
            'Tổng',
            ...(
              [
                'netSalesVnd',
                'orders',
                'units',
                'visitors',
                'grossSalesVnd',
                'discountVnd',
                'shippingDiscountVnd',
                'cancelledOrders',
                'buyers',
                'productViews',
                'cartAdds',
                'newAccounts',
              ] as const
            ).map((key) => report.series.reduce((sum, point) => sum + point[key], 0)),
            null,
          ],
        },
      ],
    },
    {
      name: 'Thời điểm & đơn',
      title: 'Khi nào khách mua và đơn trông thế nào',
      subtitle: `${subtitle} · giờ Việt Nam`,
      tables: [
        {
          title: 'Theo thứ trong tuần',
          columns: [
            { header: 'Thứ', width: 14 },
            { header: 'Đơn', format: 'int' },
            { header: 'Sản phẩm', format: 'int' },
            { header: 'Doanh thu thuần', format: 'vnd', width: 18 },
          ],
          rows: report.sales.byWeekday.map((slot, day) => [WEEKDAYS[day], slot.orders, slot.units, slot.netSalesVnd]),
        },
        {
          title: 'Theo giờ trong ngày',
          columns: [
            { header: 'Giờ', width: 14 },
            { header: 'Đơn', format: 'int' },
            { header: 'Sản phẩm', format: 'int' },
            { header: 'Doanh thu thuần', format: 'vnd', width: 18 },
          ],
          rows: report.sales.byHour.map((slot, hour) => [
            `${hour}:00 – ${hour + 1}:00`,
            slot.orders,
            slot.units,
            slot.netSalesVnd,
          ]),
        },
        slices(report.sales.orderValueBands, 'Đơn theo giá trị', false),
        slices(report.sales.itemsPerOrder, 'Số mẫu trong mỗi đơn', false),
        {
          title: 'Phí giao',
          columns: [
            { header: 'Chỉ số', width: 32 },
            { header: 'Số tiền', format: 'vnd', width: 18 },
          ],
          rows: [['Phí giao thu của khách', report.sales.shippingFeeVnd]],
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
        slices(report.products.stockAge, 'Tuổi hàng tồn (số mẫu còn hàng, giá trị theo giá nhập)', false),
        slices(report.products.stockByCategory, 'Tồn kho theo nhóm (số chiếc, giá trị theo giá nhập)'),
        slices(report.products.categoryProfit, 'Lãi gộp theo nhóm (mẫu có giá nhập)'),
        {
          title: 'Bản đồ quan tâm: xem, thêm giỏ và bán trong thời gian đã chọn',
          columns: [
            { header: 'Mẫu', width: 48 },
            { header: 'Lượt xem', format: 'int' },
            { header: 'Thêm giỏ', format: 'int' },
            { header: 'Đã bán', format: 'int' },
            { header: 'Doanh thu thuần', format: 'vnd', width: 18 },
            { header: 'Tồn kho', format: 'int' },
          ],
          rows: report.products.interestMap.map((item) => [
            item.name,
            item.views,
            item.cartAdds,
            item.units,
            item.netSalesVnd,
            item.stock,
          ]),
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
      name: 'Phân tích khách',
      title: 'Phân tích khách hàng',
      subtitle: `${subtitle} · số trọn đời tính tới ngày cuối đã chọn`,
      tables: [
        {
          title: 'Toàn bộ khách hàng',
          columns: [
            { header: 'Chỉ số', width: 40 },
            { header: 'Giá trị', format: 'decimal', width: 18 },
          ],
          rows: [
            ['Tổng tài khoản', crm.accounts],
            ['Khách hoạt động trong thời gian đã chọn', crm.activeInPeriod],
            ['Đã từng mua', crm.buyers],
            ['Chưa từng mua', crm.neverBought],
            ['Mua từ 2 lần', crm.repeatBuyers],
            ['Tỉ lệ mua lại (%)', round1(sharePercent(crm.repeatBuyers, crm.buyers))],
            ['Số đơn trung bình mỗi khách đã mua', round1(crm.ordersPerBuyer)],
            ['Số ngày trung bình giữa hai đơn', round1(crm.daysBetweenOrders)],
            ['Số ngày từ tạo tài khoản tới đơn đầu (trung vị)', round1(crm.daysToFirstOrder)],
            ['Lượt xem trung bình mỗi khách hoạt động', round1(crm.viewsPerActive)],
            ['Khách có số điện thoại', crm.withPhone],
            ['Điểm được cộng', report.customers.points.earned],
            ['Điểm đã dùng', report.customers.points.used],
            ['Điểm khách đang giữ', report.customers.points.outstanding],
          ],
        },
        {
          title: 'Giá trị khách',
          columns: [
            { header: 'Chỉ số', width: 40 },
            { header: 'Giá trị', format: 'vnd', width: 18 },
          ],
          rows: [
            ['Tổng đã chi của khách đã mua', crm.lifetimeSpentVnd],
            ['Giá trị trọn đời trung bình', crm.clvVnd],
          ],
        },
        people(crm.segments, 'Phân khúc khách hàng'),
        people(crm.tiers, 'Hạng thành viên'),
        people(crm.spendBands, 'Khách theo tổng đã chi'),
        people(crm.orderCounts, 'Số đơn mỗi khách'),
        people(crm.signups, 'Cách tạo tài khoản'),
        people(
          crm.firstSources.map((slice) => ({ ...slice, label: label(slice.label) })),
          'Nguồn của đơn đầu tiên',
        ),
        people(crm.provinces, 'Khách theo tỉnh/thành'),
        people(crm.genders, 'Giới tính'),
        {
          title: 'Khách theo tháng tạo tài khoản',
          columns: [
            { header: 'Tháng', width: 14 },
            { header: 'Tài khoản', format: 'int' },
            { header: 'Đã mua', format: 'int' },
            { header: 'Tỉ lệ mua (%)', format: 'pct' },
            { header: 'Mua lại', format: 'int' },
            { header: 'Đã chi', format: 'vnd', width: 18 },
          ],
          rows: report.customers.cohorts.map((row) => [
            `${row.month.slice(5)}/${row.month.slice(0, 4)}`,
            row.accounts,
            row.buyers,
            sharePercent(row.buyers, row.accounts),
            row.repeat,
            row.spentVnd,
          ]),
        },
        {
          title: 'Khách đang quan tâm nhưng chưa mua trong thời gian đã chọn',
          columns: [
            { header: 'Khách', width: 26 },
            { header: 'Điện thoại', width: 14 },
            { header: 'Email', width: 28 },
            { header: 'Mẫu đang để ý', width: 56 },
            { header: 'Lượt xem', format: 'int' },
            { header: 'Thêm giỏ', format: 'int' },
            { header: 'Thả tim', format: 'int' },
            { header: 'Lần cuối ghé', format: 'datetime', width: 18 },
          ],
          rows: crm.interested.map((item) => [
            item.name,
            item.phone,
            item.email,
            item.interests,
            item.views,
            item.cartAdds,
            item.wishlist,
            item.lastSeenAt,
          ]),
        },
        {
          title: 'Khách có nguy cơ rời (hơn 90 ngày chưa mua lại)',
          columns: [
            { header: 'Khách', width: 26 },
            { header: 'Điện thoại', width: 14 },
            { header: 'Số đơn', format: 'int' },
            { header: 'Đã chi', format: 'vnd', width: 18 },
            { header: 'Số ngày từ đơn gần nhất', format: 'int', width: 16 },
          ],
          rows: crm.slipping.map((item) => [item.name, item.phone, item.orders, item.spentVnd, item.daysSinceOrder]),
        },
      ],
    },
    {
      name: 'Danh sách khách',
      title: 'Danh sách khách hàng',
      subtitle: `${subtitle} · các cột có chữ "đã chọn" chỉ tính thời gian đã chọn, các cột khác tính từ trước tới ngày cuối đã chọn`,
      tables: [
        {
          columns: [
            { header: 'Mã', format: 'int', width: 8 },
            { header: 'Khách', width: 26 },
            { header: 'Email', width: 30 },
            { header: 'Điện thoại', width: 14 },
            { header: 'Giới tính', width: 10 },
            { header: 'Tạo tài khoản', format: 'datetime', width: 18 },
            { header: 'Đăng ký bằng', width: 12 },
            { header: 'Phân khúc', width: 18 },
            { header: 'Hạng', width: 12 },
            { header: 'Điểm có thể dùng', format: 'int' },
            { header: 'Điểm xét hạng', format: 'int' },
            { header: 'Số đơn', format: 'int' },
            { header: 'Đơn huỷ', format: 'int' },
            { header: 'Đã chi', format: 'vnd', width: 16 },
            { header: 'Trung bình/đơn', format: 'vnd', width: 16 },
            { header: 'Đơn đầu', format: 'datetime', width: 18 },
            { header: 'Đơn gần nhất', format: 'datetime', width: 18 },
            { header: 'Số ngày từ đơn gần nhất', format: 'int' },
            { header: 'Đơn (đã chọn)', format: 'int' },
            { header: 'Chi (đã chọn)', format: 'vnd', width: 16 },
            { header: 'Lượt ghé (đã chọn)', format: 'int' },
            { header: 'Lượt xem (đã chọn)', format: 'int' },
            { header: 'Thêm giỏ (đã chọn)', format: 'int' },
            { header: 'Tìm kiếm (đã chọn)', format: 'int' },
            { header: 'Thả tim', format: 'int' },
            { header: 'Chờ báo có hàng', format: 'int' },
            { header: 'Đánh giá', format: 'int' },
            { header: 'Yêu cầu trả hàng', format: 'int' },
            { header: 'Lần cuối ghé', format: 'datetime', width: 18 },
            { header: 'Tỉnh/thành', width: 18 },
            { header: 'Nguồn đơn đầu', width: 16 },
            { header: 'Mẫu đang để ý (đã chọn)', width: 56 },
          ],
          rows: report.customers.profiles.map((item) => [
            item.userId,
            item.name,
            item.email,
            item.phone,
            item.gender === 'M' ? 'Nam' : item.gender === 'F' ? 'Nữ' : null,
            item.joinedAt,
            item.signup === 'google' ? 'Google' : 'Email',
            segmentLabel(item.segment),
            tierLabel(item.tier),
            item.pointsAvailable,
            item.pointsLifetime,
            item.orders,
            item.cancelled,
            item.spentVnd,
            item.aovVnd,
            item.firstOrderAt,
            item.lastOrderAt,
            item.daysSinceOrder,
            item.periodOrders,
            item.periodSpentVnd,
            item.visits,
            item.views,
            item.cartAdds,
            item.searches,
            item.wishlist,
            item.restockAlerts,
            item.reviews,
            item.returns,
            item.lastSeenAt,
            item.province,
            item.firstSource ? label(item.firstSource) : null,
            item.interests,
          ]),
        },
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
        {
          title: 'Đơn có ưu đãi và đơn trả giá gốc',
          columns: [
            { header: 'Nhóm', width: 24 },
            { header: 'Số đơn', format: 'int' },
            { header: 'Sản phẩm', format: 'int' },
            { header: 'Doanh thu thuần', format: 'vnd', width: 18 },
            { header: 'Giá trị đơn TB', format: 'vnd', width: 18 },
          ],
          rows: (
            [
              ['Có ưu đãi', report.promotions.withDiscount],
              ['Giá gốc', report.promotions.withoutDiscount],
            ] as const
          ).map(([name, half]) => [
            name,
            half.orders,
            half.units,
            half.netSalesVnd,
            half.orders ? Math.round(half.netSalesVnd / half.orders) : null,
          ]),
        },
        {
          title: 'Điểm thành viên',
          columns: [
            { header: 'Chỉ số', width: 32 },
            { header: 'Điểm', format: 'int' },
          ],
          rows: [
            ['Được cộng', report.customers.points.earned],
            ['Đã dùng', report.customers.points.used],
            ['Đã trừ trên đơn', report.promotions.pointsRedeemed],
            ['Khách đang giữ', report.customers.points.outstanding],
          ],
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
        slices(report.operations.statuses, 'Trạng thái hiện tại của đơn', false),
        slices(report.operations.paymentStatuses, 'Thanh toán', false),
        slices(report.operations.shippingPayers, 'Ai trả phí giao', false),
        slices(report.operations.confirmBands, 'Thời gian xác nhận đơn', false),
        slices(report.operations.deliveryBands, 'Thời gian giao tới khách', false),
        slices(
          report.operations.returnStatuses.map((row) => ({ ...row, label: `return.${row.label}` })),
          'Yêu cầu trả hàng',
          false,
        ),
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
