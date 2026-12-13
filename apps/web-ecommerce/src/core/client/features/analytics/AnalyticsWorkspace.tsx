'use client';

import { useEffect, useMemo, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import type { ApexOptions } from 'apexcharts';
import Link from '@/i18n/navigation';
import Api from '@/core/client/api/Api';
import ProductImage from '@/components/ProductImage';
import { ApexChart } from '@/components/Charts/ChartCard';
import { shopDay } from '@/shared/finance';
import { changePercent, sharePercent, type AnalyticsReport, type Slice } from '@/shared/analytics';
import { showToast } from '@/shared/client/utils/toast';
import { exportAnalytics } from './exportAnalytics';
import './analytics.css';

type Range = { from: string; to: string };
type Tab = 'overview' | 'sales' | 'products' | 'customers' | 'promotions' | 'operations';
type Metric = 'netSalesVnd' | 'orders' | 'units' | 'visitors';

const DAY = 86_400_000;
const addDays = (day: string, days: number) => new Date(Date.parse(day) + days * DAY).toISOString().slice(0, 10);

// Shop days (Vietnam time). Each preset ends today, or at the end of the month it names.
const PRESETS: { id: string; label: string; range: () => Range }[] = [
  { id: 'today', label: 'Hôm nay', range: () => ({ from: shopDay(new Date()), to: shopDay(new Date()) }) },
  {
    id: 'yesterday',
    label: 'Hôm qua',
    range: () => ({ from: addDays(shopDay(new Date()), -1), to: addDays(shopDay(new Date()), -1) }),
  },
  { id: '7d', label: '7 ngày', range: () => ({ from: addDays(shopDay(new Date()), -6), to: shopDay(new Date()) }) },
  { id: '30d', label: '30 ngày', range: () => ({ from: addDays(shopDay(new Date()), -29), to: shopDay(new Date()) }) },
  {
    id: 'month',
    label: 'Tháng này',
    range: () => ({ from: `${shopDay(new Date()).slice(0, 7)}-01`, to: shopDay(new Date()) }),
  },
  {
    id: 'lastMonth',
    label: 'Tháng trước',
    range: () => {
      const end = addDays(`${shopDay(new Date()).slice(0, 7)}-01`, -1);
      return { from: `${end.slice(0, 7)}-01`, to: end };
    },
  },
  { id: '90d', label: '90 ngày', range: () => ({ from: addDays(shopDay(new Date()), -89), to: shopDay(new Date()) }) },
  {
    id: 'year',
    label: 'Năm nay',
    range: () => ({ from: `${shopDay(new Date()).slice(0, 4)}-01-01`, to: shopDay(new Date()) }),
  },
];

const TABS: { id: Tab; label: string }[] = [
  { id: 'overview', label: 'Tổng quan' },
  { id: 'sales', label: 'Doanh thu' },
  { id: 'products', label: 'Sản phẩm' },
  { id: 'customers', label: 'Khách hàng' },
  { id: 'promotions', label: 'Khuyến mãi' },
  { id: 'operations', label: 'Vận hành' },
];

const METRICS: { id: Metric; label: string; money?: boolean }[] = [
  { id: 'netSalesVnd', label: 'Doanh thu', money: true },
  { id: 'orders', label: 'Đơn hàng' },
  { id: 'units', label: 'Sản phẩm bán ra' },
  { id: 'visitors', label: 'Lượt ghé shop' },
];

const WEEKDAYS = ['Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy', 'Chủ nhật'];
const WEEKDAYS_SHORT = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

const LABELS: Record<string, string> = {
  COURIER_COD: 'Giao tận nơi',
  DIRECT_MEETING: 'Giao dịch trực tiếp',
  OTHER: 'Chưa phân loại',
  full: 'Thanh toán đủ trước',
  deposit: 'Đặt cọc, trả phần còn lại sau',
  counter: 'Bán tại quầy',
  other: 'Chưa ghi nhận',
  web: 'Website',
  direct: 'Truy cập trực tiếp',
  facebook: 'Facebook',
  google: 'Google',
  tiktok: 'TikTok',
  zalo: 'Zalo',
  newsletter: 'Email',
  member: 'Giá thành viên',
  voucher: 'Mã giảm giá',
  rank: 'Ưu đãi hạng',
  legacy: 'Giảm giá khác',
  freeship: 'Hỗ trợ phí giao',
  new: 'Hàng mới (new)',
  preowned: 'Hàng 2hand',
  incomplete: 'Thiếu phụ kiện',
  defective: 'Có lỗi',
};

const PALETTE = ['#102a43', '#1f9d6b', '#e3b341', '#2563eb', '#db2777', '#7c3aed', '#0891b2', '#94a3b8'];

export default function AnalyticsWorkspace() {
  const locale = useLocale();
  const reasons = useTranslations('cancellation.reasons');
  const [preset, setPreset] = useState('30d');
  const [range, setRange] = useState<Range>(() => PRESETS[3].range());
  const [draft, setDraft] = useState<Range>(range);
  const [tab, setTab] = useState<Tab>('overview');
  const [metric, setMetric] = useState<Metric>('netSalesVnd');
  const [report, setReport] = useState<AnalyticsReport>();
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setFailed(false);
    Api.get<AnalyticsReport>('/admin/analytics/report', { params: range, silent: true })
      .then(({ data }) => active && setReport(data))
      .catch(() => active && setFailed(true))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [range, revision]);

  const nf = useMemo(() => new Intl.NumberFormat(locale === 'en' ? 'en-GB' : 'vi-VN'), [locale]);
  const money = (value: number | null | undefined) =>
    value === null || value === undefined ? '—' : `${nf.format(Math.round(value))} ₫`;
  // Large amounts shortened for chart axes and cards: 12,5 tr ₫, 1,2 tỷ ₫.
  const shortMoney = (value: number) =>
    Math.abs(value) >= 1e9
      ? `${(value / 1e9).toLocaleString('vi-VN', { maximumFractionDigits: 2 })} tỷ`
      : Math.abs(value) >= 1e6
        ? `${(value / 1e6).toLocaleString('vi-VN', { maximumFractionDigits: 1 })} tr`
        : Math.abs(value) >= 1e3
          ? `${Math.round(value / 1e3).toLocaleString('vi-VN')}k`
          : nf.format(value);
  const count = (value: number) => nf.format(value);
  const dayLabel = (key: string) =>
    key.length === 7 ? `T${Number(key.slice(5))}/${key.slice(2, 4)}` : `${key.slice(8, 10)}/${key.slice(5, 7)}`;
  const label = (value: string) => LABELS[value] ?? value;

  const applyPreset = (id: string) => {
    const next = PRESETS.find((item) => item.id === id)!.range();
    setPreset(id);
    setRange(next);
    setDraft(next);
  };

  const [exporting, setExporting] = useState(false);
  const exportXlsx = async () => {
    if (!report || exporting) return;
    setExporting(true);
    try {
      await exportAnalytics(report, label);
    } catch {
      showToast.error('Chưa xuất được file Excel. Thử lại sau.');
    } finally {
      setExporting(false);
    }
  };

  const c = report?.current,
    p = report?.previous;
  // Visits are counted from browsing events; fewer visits than orders means tracking missed most of the period.
  const tracked = (t?: { visitors: number; orders: number }) => !!t && t.visitors > 0 && t.visitors >= t.orders;

  // Plain sentences a busy owner reads first.
  const insights = useMemo(() => {
    if (!report || !c) return [];
    const list: { tone: 'good' | 'warn' | 'info'; title: string; text: string }[] = [];
    list.push({
      tone: 'info',
      title: `${count(c.units)} mẫu · ${count(c.orders)} đơn`,
      text: `Doanh thu thuần ${money(c.netSalesVnd)}${
        c.deliveredOrders ? `, đã giao ${count(c.deliveredOrders)} đơn (${count(c.deliveredUnits)} mẫu)` : ''
      }.`,
    });
    let peak = { day: 0, hour: 0, value: 0 };
    report.heatmap.forEach((row, day) =>
      row.forEach((value, hour) => {
        if (value > peak.value) peak = { day, hour, value };
      }),
    );
    if (peak.value > 0)
      list.push({
        tone: 'good',
        title: `Giờ chốt đơn: ${WEEKDAYS[peak.day]} ${peak.hour}:00`,
        text: `Khung ${peak.hour}:00–${peak.hour + 1}:00 có nhiều đơn nhất. Lên bài, chạy live hoặc mở sale lúc này.`,
      });
    const top = report.products.topBySales[0];
    if (top)
      list.push({
        tone: 'good',
        title: 'Mẫu bán chạy nhất',
        text: `${top.name}: ${count(top.units)} chiếc, ${money(top.netSalesVnd)}.`,
      });
    if (tracked(c))
      list.push({
        tone: 'info',
        title: `Chuyển đổi ${sharePercent(c.orders, c.visitors).toLocaleString('vi-VN')}%`,
        text: `${count(c.visitors)} lượt ghé shop, ${count(c.orders)} đơn được đặt.`,
      });
    const lost = report.customers.checkouts;
    if (lost.abandoned > 0)
      list.push({
        tone: 'warn',
        title: `${count(lost.abandoned)} khách bỏ dở thanh toán`,
        text: `Giỏ hàng ${money(lost.abandonedVnd)} chưa được trả. Danh sách ở tab Khách hàng, nhắn lại cho họ.`,
      });
    if (report.products.restock.length > 0)
      list.push({
        tone: 'warn',
        title: `${count(report.products.restock.length)} mẫu hết hàng vẫn được hỏi`,
        text: `Khách vẫn xem, thêm giỏ hoặc thả tim. Nên nhập lại: ${report.products.restock[0].name}.`,
      });
    if (report.products.stock.slowMovers > 0)
      list.push({
        tone: 'warn',
        title: `${count(report.products.stock.slowMovers)} mẫu tồn lâu`,
        text: 'Còn hàng nhưng hơn 60 ngày chưa bán được. Có thể cân nhắc đưa vào đợt sale.',
      });
    if (c.createdOrders > 0 && c.cancelledOrders / c.createdOrders >= 0.15)
      list.push({
        tone: 'warn',
        title: `Tỉ lệ huỷ ${sharePercent(c.cancelledOrders, c.createdOrders).toLocaleString('vi-VN')}%`,
        text: 'Cao hơn mức thường gặp. Xem lý do huỷ ở tab Vận hành.',
      });
    // Warnings first, at most four cards so the strip stays one row.
    return [...list.filter((i) => i.tone === 'warn'), ...list.filter((i) => i.tone !== 'warn')].slice(0, 4);
    // `money` and `count` only format.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [report]);

  return (
    <div className="ana">
      <header className="ana-head">
        <div>
          <p className="ana-eyebrow">Thống kê & báo cáo</p>
          <h1>Shop đang bán thế nào?</h1>
          {report && (
            <p className="ana-period">
              {dayLabel(report.from)}/{report.from.slice(0, 4)} – {dayLabel(report.to)}/{report.to.slice(0, 4)}
              <span>
                so với {dayLabel(report.previousFrom)} – {dayLabel(report.previousTo)}
              </span>
            </p>
          )}
        </div>
        <div className="ana-head-actions">
          <button type="button" className="ana-ghost" onClick={() => setRevision((n) => n + 1)} disabled={loading}>
            Làm mới
          </button>
          <button type="button" className="ana-ghost is-strong" onClick={exportXlsx} disabled={!report || exporting}>
            {exporting ? 'Đang tạo file…' : 'Xuất Excel'}
          </button>
        </div>
      </header>

      <div className="ana-toolbar">
        <div className="ana-chips" role="group" aria-label="Chọn kỳ">
          {PRESETS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={preset === item.id ? 'is-active' : ''}
              onClick={() => applyPreset(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>
        <form
          className="ana-custom"
          onSubmit={(event) => {
            event.preventDefault();
            if (draft.from && draft.to && draft.from <= draft.to) {
              setPreset('custom');
              setRange({ ...draft });
            }
          }}
        >
          <input
            type="date"
            value={draft.from}
            max={draft.to}
            onChange={(e) => setDraft({ ...draft, from: e.target.value })}
            aria-label="Từ ngày"
          />
          <span aria-hidden="true">→</span>
          <input
            type="date"
            value={draft.to}
            min={draft.from}
            onChange={(e) => setDraft({ ...draft, to: e.target.value })}
            aria-label="Đến ngày"
          />
          <button type="submit" className={preset === 'custom' ? 'is-active' : ''}>
            Xem
          </button>
        </form>
      </div>

      <nav className="ana-tabs" aria-label="Nhóm thống kê">
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            className={tab === item.id ? 'is-active' : ''}
            aria-current={tab === item.id ? 'page' : undefined}
            onClick={() => setTab(item.id)}
          >
            {item.label}
          </button>
        ))}
      </nav>

      {failed ? (
        <div className="ana-empty" role="alert">
          Chưa tải được số liệu.{' '}
          <button type="button" onClick={() => setRevision((n) => n + 1)}>
            Thử lại
          </button>
        </div>
      ) : !report || !c || !p ? (
        <div className="ana-skeleton" aria-busy="true">
          {Array.from({ length: 8 }, (_, i) => (
            <span key={i} />
          ))}
        </div>
      ) : (
        <div className={`ana-body${loading ? ' is-loading' : ''}`} aria-busy={loading}>
          {tab === 'overview' && (
            <>
              {insights.length > 0 && (
                <section className="ana-insights" aria-label="Điểm nhanh">
                  {insights.map((item) => (
                    <article key={item.title} className={`is-${item.tone}`}>
                      <strong>{item.title}</strong>
                      <p>{item.text}</p>
                    </article>
                  ))}
                </section>
              )}
              <section className="ana-kpis">
                <Kpi
                  label="Doanh thu thuần"
                  value={money(c.netSalesVnd)}
                  now={c.netSalesVnd}
                  before={p.netSalesVnd}
                  hint="Tiền hàng sau giảm giá của đơn đặt trong kỳ (không tính đơn huỷ)"
                  spark={report.series.map((s) => s.netSalesVnd)}
                  lead
                />
                <Kpi
                  label="Đơn đặt"
                  value={count(c.orders)}
                  sub={`${count(c.units)} mẫu · ${count(c.buyers)} người mua`}
                  now={c.orders}
                  before={p.orders}
                />
                <Kpi
                  label="Đơn đã giao"
                  value={`${count(c.deliveredOrders)} đơn`}
                  sub={`${count(c.deliveredUnits)} mẫu · ${shortMoney(c.deliveredSalesVnd)} ₫`}
                  now={c.deliveredOrders}
                  before={p.deliveredOrders}
                />
                <Kpi
                  label="Giá trị đơn trung bình"
                  value={money(c.aovVnd)}
                  sub={
                    c.orders
                      ? `${(c.units / c.orders).toLocaleString('vi-VN', { maximumFractionDigits: 1 })} mẫu/đơn`
                      : undefined
                  }
                  now={c.aovVnd}
                  before={p.aovVnd}
                />
                <Kpi
                  label="Khách mua"
                  value={count(c.buyers)}
                  sub={`${count(c.buyers - c.returningBuyers)} mới · ${count(c.returningBuyers)} quay lại`}
                  now={c.buyers}
                  before={p.buyers}
                />
                <Kpi label="Tài khoản mới" value={count(c.newCustomers)} now={c.newCustomers} before={p.newCustomers} />
                <Kpi
                  label="Tỉ lệ huỷ"
                  value={`${sharePercent(c.cancelledOrders, c.createdOrders).toLocaleString('vi-VN')}%`}
                  sub={`${count(c.cancelledOrders)}/${count(c.createdOrders)} đơn`}
                  now={sharePercent(c.cancelledOrders, c.createdOrders)}
                  before={sharePercent(p.cancelledOrders, p.createdOrders)}
                  lowerIsBetter
                />
                <Kpi
                  label="Chuyển đổi"
                  value={tracked(c) ? `${sharePercent(c.orders, c.visitors).toLocaleString('vi-VN')}%` : '—'}
                  sub={
                    tracked(c)
                      ? `${count(c.visitors)} lượt ghé · ${count(c.productViews)} lượt xem mẫu`
                      : `Chưa đủ dữ liệu lượt ghé (${count(c.visitors)} lượt ghi nhận)`
                  }
                  now={tracked(c) ? sharePercent(c.orders, c.visitors) : undefined}
                  before={tracked(p) ? sharePercent(p.orders, p.visitors) : null}
                />
              </section>
              <section className="ana-grid-2">
                <Card title="Doanh thu theo thời gian" note="Đường nét đứt: kỳ trước cùng độ dài" wide>
                  <TrendChart report={report} metric="netSalesVnd" format={shortMoney} labels={dayLabel} />
                </Card>
                <Card title="Phễu mua hàng" note="Từ lúc ghé shop đến khi nhận hàng">
                  <Funnel
                    steps={[
                      ['Ghé shop', report.funnel.visitors],
                      ['Xem mẫu', report.funnel.productViewers],
                      ['Thêm vào giỏ', report.funnel.cartSessions],
                      ['Tới bước thanh toán', report.funnel.checkouts],
                      ['Đặt hàng', report.funnel.orders],
                      ['Đã giao', report.funnel.delivered],
                    ]}
                    format={count}
                  />
                </Card>
              </section>
              <section className="ana-grid-2">
                <Card title="Top mẫu bán chạy" action={<button onClick={() => setTab('products')}>Xem tất cả</button>}>
                  <ProductList items={report.products.topBySales.slice(0, 5)} money={money} count={count} />
                </Card>
                <Card title="Giờ vàng chốt đơn" note="Số đơn theo thứ và giờ trong ngày">
                  <Heatmap grid={report.heatmap} />
                </Card>
              </section>
            </>
          )}

          {tab === 'sales' && (
            <>
              <div className="ana-segment" role="group" aria-label="Chỉ số">
                {METRICS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className={metric === item.id ? 'is-active' : ''}
                    onClick={() => setMetric(item.id)}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
              <Card
                title={`${METRICS.find((m) => m.id === metric)!.label} theo ${report.granularity === 'day' ? 'ngày' : 'tháng'}`}
                note="Đường nét đứt: kỳ trước cùng độ dài"
              >
                <TrendChart
                  report={report}
                  metric={metric}
                  format={metric === 'netSalesVnd' ? shortMoney : count}
                  labels={dayLabel}
                  tall
                />
              </Card>
              <section className="ana-kpis is-compact">
                <Kpi
                  label="Tiền hàng theo giá niêm yết"
                  value={money(c.grossSalesVnd)}
                  now={c.grossSalesVnd}
                  before={p.grossSalesVnd}
                />
                <Kpi
                  label="Giảm giá trên đơn"
                  value={money(c.discountVnd)}
                  now={c.discountVnd}
                  before={p.discountVnd}
                  lowerIsBetter
                />
                <Kpi label="Doanh thu thuần" value={money(c.netSalesVnd)} now={c.netSalesVnd} before={p.netSalesVnd} />
                <Kpi
                  label="Đã giao trong kỳ"
                  value={money(c.deliveredSalesVnd)}
                  sub={`${count(c.deliveredOrders)} đơn · ${count(c.deliveredUnits)} mẫu`}
                  now={c.deliveredSalesVnd}
                  before={p.deliveredSalesVnd}
                />
              </section>
              <Card title="Chi tiết từng kỳ">
                <div className="ana-table-wrap">
                  <table className="ana-table">
                    <thead>
                      <tr>
                        <th>{report.granularity === 'day' ? 'Ngày' : 'Tháng'}</th>
                        <th>Doanh thu thuần</th>
                        <th>Đơn</th>
                        <th>Mẫu</th>
                        <th>Lượt ghé</th>
                      </tr>
                    </thead>
                    <tbody>
                      {[...report.series].reverse().map((point) => (
                        <tr key={point.key} className={point.orders ? '' : 'is-quiet'}>
                          <td>{dayLabel(point.key)}</td>
                          <td>{money(point.netSalesVnd)}</td>
                          <td>{count(point.orders)}</td>
                          <td>{count(point.units)}</td>
                          <td>{count(point.visitors)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>
            </>
          )}

          {tab === 'products' && (
            <>
              <section className="ana-kpis is-compact">
                <Kpi
                  label="Mẫu đang bán"
                  value={count(report.products.stock.listed)}
                  sub={`${count(report.products.stock.inStock)} còn hàng · ${count(report.products.stock.outOfStock)} hết hàng`}
                />
                <Kpi
                  label="Tồn kho"
                  value={`${count(report.products.stock.units)} chiếc`}
                  sub={`Vốn ${money(report.products.stock.valueAtCostVnd)}`}
                />
                <Kpi
                  label="Tồn lâu (>60 ngày)"
                  value={count(report.products.stock.slowMovers)}
                  sub="Còn hàng, chưa bán 60 ngày"
                />
                <Kpi
                  label="Lãi gộp ước tính"
                  value={money(report.products.profit.grossProfitVnd)}
                  sub={
                    report.products.profit.netSalesVnd
                      ? `Biên ${sharePercent(report.products.profit.grossProfitVnd, report.products.profit.netSalesVnd).toLocaleString('vi-VN')}% · theo giá nhập hiện tại`
                      : 'Theo giá nhập hiện tại'
                  }
                  hint={`${report.products.profit.coveredUnits}/${report.products.profit.units} sản phẩm bán ra có giá nhập`}
                />
              </section>
              <Card title="Bảng xếp hạng mẫu bán chạy" note="Doanh thu đã trừ giảm giá; lãi gộp theo giá nhập hiện tại">
                <ProductTable items={report.products.topBySales} money={money} count={count} mode="sold" />
              </Card>
              <Card
                title="Hết hàng nhưng khách vẫn quan tâm"
                note="Gợi ý nhập lại: khách vẫn xem, thêm giỏ hoặc thả tim trong kỳ"
              >
                {report.products.restock.length ? (
                  <ProductTable items={report.products.restock} money={money} count={count} mode="restock" />
                ) : (
                  <p className="ana-muted">Không có mẫu hết hàng nào được hỏi trong kỳ.</p>
                )}
              </Card>
              <section className="ana-grid-2">
                <Card title="Bán theo khoảng giá" note="Khách hay mua ở tầm giá nào">
                  <Bars slices={report.products.priceBands} format={count} unit="chiếc" />
                </Card>
                <Card title="Bán theo tình trạng">
                  <Donut
                    slices={report.products.conditions.map((slice) => ({ ...slice, label: label(slice.label) }))}
                    money={money}
                    byAmount
                  />
                </Card>
              </section>
              <section className="ana-grid-2">
                <Card title="Theo nhóm sản phẩm">
                  <Donut slices={report.products.categories} money={money} byAmount />
                </Card>
                <Card title="Theo thương hiệu">
                  <Bars slices={report.products.brands} format={money} byAmount />
                </Card>
              </section>
              <Card
                title="Còn hàng, được xem nhiều nhưng chưa bán"
                note="Khách quan tâm, cần đẩy thêm: ảnh, giá, ưu đãi"
              >
                {report.products.viewedNotSold.length ? (
                  <ProductTable items={report.products.viewedNotSold} money={money} count={count} mode="interest" />
                ) : (
                  <p className="ana-muted">Chưa có mẫu nào như vậy trong kỳ.</p>
                )}
              </Card>
              <section className="ana-grid-2">
                <Card title="Được thả tim nhiều nhất" note="Mẫu khách muốn mua sau">
                  {report.products.mostWished.length ? (
                    <ol className="ana-rank">
                      {report.products.mostWished.map((item, index) => (
                        <li key={item.productId}>
                          <span className="ana-rank-no">{index + 1}</span>
                          <Link href={`/admin/products/${item.productId}`}>{item.name}</Link>
                          <small>{item.stock ? `còn ${count(item.stock)}` : 'hết hàng'}</small>
                          <b>{count(item.wishlists ?? 0)} tim</b>
                        </li>
                      ))}
                    </ol>
                  ) : (
                    <p className="ana-muted">Chưa có lượt thả tim trong kỳ.</p>
                  )}
                </Card>
                <Card title="Ô gợi ý sản phẩm" note='Các ô "có thể bạn thích" trên shop'>
                  <p className="ana-big">
                    {report.products.recommendations.impressions
                      ? `${sharePercent(report.products.recommendations.clicks, report.products.recommendations.impressions).toLocaleString('vi-VN')}%`
                      : '—'}
                    <small>
                      {count(report.products.recommendations.clicks)} lượt bấm trên{' '}
                      {count(report.products.recommendations.impressions)} lượt hiện
                    </small>
                  </p>
                </Card>
              </section>
            </>
          )}

          {tab === 'customers' && (
            <>
              <section className="ana-kpis is-compact">
                <Kpi label="Khách mua" value={count(c.buyers)} now={c.buyers} before={p.buyers} />
                <Kpi
                  label="Khách mới mua"
                  value={count(c.buyers - c.returningBuyers)}
                  now={c.buyers - c.returningBuyers}
                  before={p.buyers - p.returningBuyers}
                />
                <Kpi
                  label="Khách quay lại"
                  value={count(c.returningBuyers)}
                  sub={`${sharePercent(c.returningBuyers, c.buyers).toLocaleString('vi-VN')}% khách mua`}
                  now={c.returningBuyers}
                  before={p.returningBuyers}
                />
                <Kpi label="Tài khoản mới" value={count(c.newCustomers)} now={c.newCustomers} before={p.newCustomers} />
              </section>
              <section className="ana-grid-2">
                <Card title="Khách mua nhiều nhất">
                  {report.customers.top.length ? (
                    <ol className="ana-rank">
                      {report.customers.top.map((customer, index) => (
                        <li key={customer.userId}>
                          <span className="ana-rank-no">{index + 1}</span>
                          <Link href={`/admin/customers/${customer.userId}`}>{customer.name}</Link>
                          <small>{count(customer.orders)} đơn</small>
                          <b>{money(customer.spentVnd)}</b>
                        </li>
                      ))}
                    </ol>
                  ) : (
                    <p className="ana-muted">Chưa có đơn trong kỳ.</p>
                  )}
                </Card>
                <Card title="Khu vực đặt hàng" note="Theo tỉnh/thành nhận hàng">
                  <Bars slices={report.customers.provinces} format={count} />
                </Card>
              </section>
              <Card
                title="Thanh toán bỏ dở"
                note={`${count(report.customers.checkouts.started)} khách tới bước thanh toán, ${count(report.customers.checkouts.completed)} khách đã trả. Nhắn lại cho những khách dưới đây.`}
              >
                {report.customers.checkouts.recent.length ? (
                  <div className="ana-table-wrap">
                    <table className="ana-table">
                      <thead>
                        <tr>
                          <th>Khách</th>
                          <th>Mẫu trong giỏ</th>
                          <th>Giá trị</th>
                          <th>Lúc</th>
                        </tr>
                      </thead>
                      <tbody>
                        {report.customers.checkouts.recent.map((row) => (
                          <tr key={row.userId}>
                            <td>
                              <Link href={`/admin/customers/${row.userId}`}>{row.name}</Link>
                            </td>
                            <td className="ana-cell-wrap">{row.items}</td>
                            <td>{money(row.totalVnd)}</td>
                            <td>
                              {new Date(row.at).toLocaleString('vi-VN', {
                                timeZone: 'Asia/Ho_Chi_Minh',
                                day: '2-digit',
                                month: '2-digit',
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className="ana-muted">Không có khách nào bỏ dở thanh toán trong kỳ.</p>
                )}
              </Card>
              <Card title="Đánh giá sản phẩm">
                <p className="ana-big">
                  {c.ratingAverage === null ? '—' : `${c.ratingAverage.toLocaleString('vi-VN')}★`}
                  <small>{count(c.reviews)} đánh giá mới trong kỳ</small>
                </p>
              </Card>
            </>
          )}

          {tab === 'promotions' && (
            <>
              <section className="ana-kpis is-compact">
                <Kpi
                  label="Tổng giảm giá"
                  value={money(c.discountVnd + c.shippingDiscountVnd)}
                  now={c.discountVnd + c.shippingDiscountVnd}
                  before={p.discountVnd + p.shippingDiscountVnd}
                  lowerIsBetter
                />
                <Kpi
                  label="Giảm trên tiền hàng"
                  value={`${sharePercent(c.discountVnd, c.grossSalesVnd).toLocaleString('vi-VN')}%`}
                  sub="Tỉ lệ giảm giá / giá niêm yết"
                />
                <Kpi
                  label="Hỗ trợ phí giao"
                  value={money(c.shippingDiscountVnd)}
                  now={c.shippingDiscountVnd}
                  before={p.shippingDiscountVnd}
                />
                <Kpi label="Điểm đã dùng" value={count(report.promotions.pointsRedeemed)} />
              </section>
              <section className="ana-grid-2">
                <Card title="Giảm giá đến từ đâu">
                  <Donut
                    slices={report.promotions.breakdown.map((s) => ({
                      ...s,
                      label: label(s.label),
                      amountVnd: s.value,
                    }))}
                    money={money}
                    byAmount
                  />
                </Card>
                <Card title="Mã được dùng nhiều nhất">
                  {report.promotions.codes.length ? (
                    <table className="ana-table">
                      <thead>
                        <tr>
                          <th>Mã</th>
                          <th>Số đơn</th>
                          <th>Đã giảm</th>
                        </tr>
                      </thead>
                      <tbody>
                        {report.promotions.codes.map((code) => (
                          <tr key={code.code}>
                            <td>
                              <code>{code.code}</code>
                            </td>
                            <td>{count(code.orders)}</td>
                            <td>{money(code.discountVnd)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  ) : (
                    <p className="ana-muted">Chưa có mã nào được dùng.</p>
                  )}
                </Card>
              </section>
            </>
          )}

          {tab === 'operations' && (
            <>
              <section className="ana-kpis is-compact">
                <Kpi
                  label="Xác nhận đơn trung bình"
                  value={
                    report.operations.confirmHoursAverage === null
                      ? '—'
                      : `${report.operations.confirmHoursAverage.toLocaleString('vi-VN')} giờ`
                  }
                  sub="Từ lúc đặt đến lúc shop xác nhận"
                />
                <Kpi
                  label="Thời gian tới tay khách"
                  value={
                    report.operations.deliveryDaysAverage === null
                      ? '—'
                      : `${report.operations.deliveryDaysAverage.toLocaleString('vi-VN')} ngày`
                  }
                  sub="Từ lúc đặt đến lúc giao xong"
                />
                <Kpi
                  label="Đơn huỷ"
                  value={count(c.cancelledOrders)}
                  now={c.cancelledOrders}
                  before={p.cancelledOrders}
                  lowerIsBetter
                />
                <Kpi label="Yêu cầu đổi trả" value={count(report.operations.returns)} />
              </section>
              <section className="ana-grid-2">
                <Card title="Cách nhận hàng">
                  <Donut
                    slices={report.operations.fulfillment.map((s) => ({ ...s, label: label(s.label) }))}
                    money={money}
                  />
                </Card>
                <Card title="Cách thanh toán">
                  <Donut
                    slices={report.operations.paymentPlans.map((s) => ({ ...s, label: label(s.label) }))}
                    money={money}
                  />
                </Card>
              </section>
              <section className="ana-grid-2">
                <Card title="Nguồn khách đặt hàng" note="Theo liên kết khách bấm vào (UTM)">
                  <Bars
                    slices={report.operations.sources.map((s) => ({ ...s, label: label(s.label) }))}
                    format={count}
                  />
                </Card>
                <Card title="Kênh bán">
                  <Bars
                    slices={report.operations.channels.map((s) => ({ ...s, label: label(s.label) }))}
                    format={count}
                  />
                </Card>
              </section>
              <section className="ana-grid-2">
                <Card title="Lý do huỷ đơn">
                  {report.operations.cancelReasons.length ? (
                    <Bars
                      slices={report.operations.cancelReasons.map((s) => ({
                        ...s,
                        label: reasons.has(s.label) ? reasons(s.label) : label(s.label),
                      }))}
                      format={count}
                    />
                  ) : (
                    <p className="ana-muted">Không có đơn huỷ trong kỳ.</p>
                  )}
                </Card>
                <Card title="Khách tìm gì nhiều nhất">
                  {report.searches.length ? (
                    <ol className="ana-rank">
                      {report.searches.map((search, index) => (
                        <li key={search.query}>
                          <span className="ana-rank-no">{index + 1}</span>
                          <span>{search.query}</span>
                          <b>{count(search.count)} lượt</b>
                        </li>
                      ))}
                    </ol>
                  ) : (
                    <p className="ana-muted">Chưa có lượt tìm kiếm trong kỳ.</p>
                  )}
                </Card>
              </section>
            </>
          )}
        </div>
      )}
    </div>
  );
}

function Card({
  title,
  note,
  action,
  wide,
  children,
}: {
  title: string;
  note?: string;
  action?: React.ReactNode;
  wide?: boolean;
  children: React.ReactNode;
}) {
  return (
    <section className={`ana-card${wide ? ' is-wide' : ''}`}>
      <header>
        <div>
          <h2>{title}</h2>
          {note && <p>{note}</p>}
        </div>
        {action && <div className="ana-card-action">{action}</div>}
      </header>
      {children}
    </section>
  );
}

// One figure with its change against the previous period. `lowerIsBetter` flips the colour (cancellations, discounts).
function Kpi({
  label,
  value,
  sub,
  hint,
  now,
  before,
  spark,
  lead,
  lowerIsBetter,
}: {
  label: string;
  value: string;
  sub?: string;
  hint?: string;
  now?: number | null;
  before?: number | null;
  spark?: number[];
  lead?: boolean;
  lowerIsBetter?: boolean;
}) {
  const change = now === undefined ? undefined : changePercent(now, before);
  const good = change !== null && change !== undefined && (lowerIsBetter ? change <= 0 : change >= 0);
  return (
    <article className={`ana-kpi${lead ? ' is-lead' : ''}`} title={hint}>
      <p className="ana-kpi-label">{label}</p>
      <p className="ana-kpi-value">{value}</p>
      {sub && <p className="ana-kpi-sub">{sub}</p>}
      {change !== undefined && (
        <p className={`ana-delta ${change === null ? 'is-flat' : good ? 'is-good' : 'is-bad'}`}>
          {change === null ? (
            before === 0 && now ? (
              'Mới so với kỳ trước'
            ) : (
              'Kỳ trước chưa có số liệu'
            )
          ) : (
            <>
              <span aria-hidden="true">{change >= 0 ? '↑' : '↓'}</span>
              {Math.abs(change).toLocaleString('vi-VN', { maximumFractionDigits: 1 })}% so với kỳ trước
            </>
          )}
        </p>
      )}
      {spark && spark.some((v) => v > 0) && <Sparkline values={spark} />}
    </article>
  );
}

function Sparkline({ values }: { values: number[] }) {
  const max = Math.max(...values, 1);
  const step = values.length > 1 ? 100 / (values.length - 1) : 100;
  const points = values.map((v, i) => `${(i * step).toFixed(2)},${(30 - (v / max) * 28).toFixed(2)}`).join(' ');
  return (
    <svg className="ana-spark" viewBox="0 0 100 32" preserveAspectRatio="none" aria-hidden="true">
      <polyline points={`0,32 ${points} 100,32`} className="ana-spark-fill" />
      <polyline points={points} className="ana-spark-line" />
    </svg>
  );
}

function TrendChart({
  report,
  metric,
  format,
  labels,
  tall,
}: {
  report: AnalyticsReport;
  metric: Metric;
  format: (value: number) => string;
  labels: (key: string) => string;
  tall?: boolean;
}) {
  const options: ApexOptions = {
    chart: { toolbar: { show: false }, zoom: { enabled: false }, fontFamily: 'inherit', animations: { speed: 400 } },
    colors: ['#1f9d6b', '#94a3b8'],
    stroke: { curve: 'smooth', width: [3, 2], dashArray: [0, 5] },
    fill: { type: ['gradient', 'solid'], opacity: [0.35, 0], gradient: { opacityFrom: 0.4, opacityTo: 0.02 } },
    dataLabels: { enabled: false },
    // The legend is drawn by the card (ApexCharts places its own outside narrow cards).
    legend: { show: false },
    grid: { borderColor: 'rgba(148,163,184,0.2)', strokeDashArray: 4 },
    xaxis: {
      categories: report.series.map((point) => labels(point.key)),
      tickAmount: Math.min(12, report.series.length),
      labels: { rotate: 0, style: { colors: '#8a99a8' } },
      axisBorder: { show: false },
      axisTicks: { show: false },
    },
    yaxis: { labels: { formatter: (value) => format(value), style: { colors: '#8a99a8' } } },
    tooltip: { y: { formatter: (value) => format(value) } },
  };
  return (
    <div className="ana-chart">
      <ul className="ana-legend" aria-hidden="true">
        <li>
          <i className="is-now" />
          Kỳ này
        </li>
        <li>
          <i className="is-before" />
          Kỳ trước
        </li>
      </ul>
      <ApexChart
        type="area"
        height={tall ? 360 : 280}
        width="100%"
        options={options}
        series={[
          { name: 'Kỳ này', data: report.series.map((point) => point[metric]) },
          { name: 'Kỳ trước', data: report.previousSeries.map((point) => point[metric]) },
        ]}
      />
    </div>
  );
}

function Funnel({ steps, format }: { steps: [string, number][]; format: (value: number) => string }) {
  const top = Math.max(...steps.map(([, value]) => value), 1);
  return (
    <ol className="ana-funnel">
      {steps.map(([name, value], index) => {
        const previous = index ? steps[index - 1][1] : null;
        return (
          <li key={name}>
            <div className="ana-funnel-bar" style={{ width: `${Math.max(6, (value / top) * 100)}%` }} />
            <span className="ana-funnel-name">{name}</span>
            <b>{format(value)}</b>
            {previous !== null && previous > 0 && value <= previous && (
              <small>{sharePercent(value, previous).toLocaleString('vi-VN')}% bước trước</small>
            )}
          </li>
        );
      })}
    </ol>
  );
}

function Heatmap({ grid }: { grid: number[][] }) {
  const max = Math.max(...grid.flat(), 1);
  return (
    <div className="ana-heat" role="img" aria-label="Số đơn theo thứ và giờ">
      <span />
      {Array.from({ length: 24 }, (_, hour) => (
        <span key={hour} className="ana-heat-hour">
          {hour % 3 === 0 ? hour : ''}
        </span>
      ))}
      {grid.map((row, day) => (
        <div key={day} className="ana-heat-row">
          <span className="ana-heat-day">{WEEKDAYS_SHORT[day]}</span>
          {row.map((value, hour) => (
            <span
              key={hour}
              className="ana-heat-cell"
              style={{ opacity: value ? 0.18 + (value / max) * 0.82 : 1 }}
              data-empty={value ? undefined : ''}
              title={`${WEEKDAYS[day]} ${hour}:00 · ${value} đơn`}
            />
          ))}
        </div>
      ))}
    </div>
  );
}

function ProductList({
  items,
  money,
  count,
}: {
  items: AnalyticsReport['products']['topBySales'];
  money: (value: number) => string;
  count: (value: number) => string;
}) {
  if (!items.length) return <p className="ana-muted">Chưa có đơn trong kỳ.</p>;
  const top = Math.max(...items.map((item) => item.netSalesVnd), 1);
  return (
    <ol className="ana-products">
      {items.map((item, index) => (
        <li key={item.productId}>
          <span className="ana-rank-no">{index + 1}</span>
          <span className="ana-thumb">
            <ProductImage src={item.imageUrl} alt={item.name} sizes="44px" className="object-contain" />
          </span>
          <span className="ana-product-name">
            <Link href={`/shop/product/${item.productId}`}>{item.name}</Link>
            <i style={{ width: `${(item.netSalesVnd / top) * 100}%` }} />
          </span>
          <span className="ana-product-figures">
            <b>{money(item.netSalesVnd)}</b>
            <small>{count(item.units)} chiếc</small>
          </span>
        </li>
      ))}
    </ol>
  );
}

// `sold`: the period's best sellers with revenue and estimated gross profit; `interest`: in stock, viewed, unsold;
// `restock`: sold out but still wanted.
function ProductTable({
  items,
  money,
  count,
  mode,
}: {
  items: AnalyticsReport['products']['topBySales'];
  money: (value: number) => string;
  count: (value: number) => string;
  mode: 'sold' | 'interest' | 'restock';
}) {
  if (!items.length) return <p className="ana-muted">Chưa có đơn trong kỳ.</p>;
  const sold = mode === 'sold';
  return (
    <div className="ana-table-wrap">
      <table className="ana-table">
        <thead>
          <tr>
            <th>Mẫu</th>
            {sold && <th>Đã bán</th>}
            {sold && <th>Doanh thu</th>}
            {sold && <th>Lãi gộp</th>}
            {!sold && <th>Tồn</th>}
            <th>Lượt xem</th>
            <th>Thêm giỏ</th>
            <th>Thả tim</th>
            {mode === 'restock' ? <th>Bán 90 ngày</th> : <th>{sold ? 'Mua/xem' : 'Giỏ/xem'}</th>}
          </tr>
        </thead>
        <tbody>
          {items.map((item) => {
            const profit = item.costVnd === null || item.costVnd === undefined ? null : item.netSalesVnd - item.costVnd;
            return (
              <tr key={item.productId}>
                <td>
                  <span className="ana-table-product">
                    <span className="ana-thumb">
                      <ProductImage src={item.imageUrl} alt={item.name} sizes="40px" className="object-contain" />
                    </span>
                    <Link href={`/admin/products/${item.productId}`}>{item.name}</Link>
                  </span>
                </td>
                {sold && <td>{count(item.units)}</td>}
                {sold && <td>{money(item.netSalesVnd)}</td>}
                {sold && (
                  <td className={profit !== null && profit < 0 ? 'is-negative' : undefined}>
                    {profit === null ? '—' : money(profit)}
                  </td>
                )}
                {!sold && <td>{count(item.stock ?? 0)}</td>}
                <td>{count(item.views)}</td>
                <td>{count(item.cartAdds)}</td>
                <td>{count(item.wishlists ?? 0)}</td>
                <td>
                  {mode === 'restock'
                    ? count(item.sold90d ?? 0)
                    : item.views
                      ? `${sharePercent(sold ? item.units : item.cartAdds, item.views).toLocaleString('vi-VN')}%`
                      : '—'}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function Donut({ slices, money, byAmount }: { slices: Slice[]; money: (value: number) => string; byAmount?: boolean }) {
  if (!slices.length) return <p className="ana-muted">Chưa có số liệu trong kỳ.</p>;
  const values = slices.map((slice) => (byAmount ? (slice.amountVnd ?? 0) : slice.value));
  const total = values.reduce((a, b) => a + b, 0);
  const options: ApexOptions = {
    labels: slices.map((slice) => slice.label),
    colors: PALETTE,
    legend: { show: false },
    dataLabels: { enabled: false },
    stroke: { width: 2 },
    plotOptions: { pie: { donut: { size: '68%' } } },
    tooltip: { y: { formatter: (value) => (byAmount ? money(value) : `${value} đơn`) } },
    chart: { fontFamily: 'inherit' },
  };
  return (
    <div className="ana-donut">
      <ApexChart type="donut" height={220} options={options} series={values} />
      <ul>
        {slices.map((slice, index) => (
          <li key={slice.label}>
            <i style={{ background: PALETTE[index % PALETTE.length] }} />
            <span>{slice.label}</span>
            <b>{sharePercent(values[index], total).toLocaleString('vi-VN')}%</b>
            <small>
              {byAmount
                ? money(values[index])
                : `${slice.value} đơn${slice.amountVnd ? ` · ${money(slice.amountVnd)}` : ''}`}
            </small>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Bars({
  slices,
  format,
  byAmount,
  unit,
}: {
  slices: Slice[];
  format: (value: number) => string;
  byAmount?: boolean;
  unit?: string;
}) {
  if (!slices.length) return <p className="ana-muted">Chưa có số liệu trong kỳ.</p>;
  const values = slices.map((slice) => (byAmount ? (slice.amountVnd ?? 0) : slice.value));
  const top = Math.max(...values, 1);
  return (
    <ul className="ana-bars">
      {slices.map((slice, index) => (
        <li key={slice.label}>
          <span>{slice.label}</span>
          <b>
            {format(values[index])}
            {unit ? ` ${unit}` : ''}
          </b>
          <i style={{ width: `${Math.max(2, (values[index] / top) * 100)}%` }} />
        </li>
      ))}
    </ul>
  );
}
