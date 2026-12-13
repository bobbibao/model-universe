'use client';

import { useContext, useEffect, useMemo, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import type { ApexOptions } from 'apexcharts';
import Link from '@/i18n/navigation';
import Api from '@/core/client/api/Api';
import ProductImage from '@/components/ProductImage';
import { ApexChart } from '@/components/Charts/ChartCard';
import { shopDay } from '@/shared/finance';
import { sharePercent, type AnalyticsReport } from '@/shared/analytics';
import { showToast } from '@/shared/client/utils/toast';
import { exportAnalytics } from './exportAnalytics';
import {
  Bars,
  Card,
  Compare,
  CompareContext,
  previousName,
  Donut,
  Gauge,
  InterestMap,
  Kpi,
  Section,
  SeriesChart,
  Treemap,
  Waterfall,
} from './parts';
import { deriveCustomers } from './customerInsights';
import { CustomerDeepDive, CustomerSummary } from './CustomerSections';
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
  PROCESSING: 'Đang xử lý',
  SHIPPED: 'Đang giao',
  DELIVERED: 'Đã giao',
  CANCELLED: 'Đã huỷ',
  PENDING: 'Chưa thanh toán',
  PAID: 'Đã thanh toán',
  shop: 'Shop trả',
  customer: 'Khách trả',
  none: 'Không phát sinh (nhận trực tiếp)',
  'return.REQUESTED': 'Chờ shop kiểm tra',
  'return.RECEIVED': 'Shop đã nhận lại',
  'return.REJECTED': 'Từ chối',
};

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

// Running totals: each value plus everything before it.
const running = (values: number[]) => {
  let total = 0;
  return values.map((value) => (total += value));
};
// A whole-number average (one decimal when `scale` is 10), 0 when nothing to divide.
const avg = (sum: number, n: number, scale = 1) => (n ? Math.round((sum / n) * scale) / scale : 0);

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

  const crm = useMemo(() => (report ? deriveCustomers(report) : null), [report]);
  const compared = report ? previousName(report.days) : 'những ngày liền trước';
  const buckets = report ? report.series.map((point) => dayLabel(point.key)) : [];
  const profit = report?.products.profit;
  const margin = profit?.netSalesVnd ? sharePercent(profit.grossProfitVnd, profit.netSalesVnd) : 0;
  // From list price to gross profit. The cost line covers only sales with a purchase price, so it is scaled to all
  // sales only when every unit has one; otherwise the last two steps say what they cover.
  const moneySteps =
    report && c
      ? [
          { label: 'Tiền hàng theo giá niêm yết', value: c.grossSalesVnd, kind: 'total' as const },
          { label: 'Giảm giá trên đơn', value: c.discountVnd, kind: 'minus' as const },
          { label: 'Doanh thu thuần', value: c.netSalesVnd, kind: 'result' as const },
          { label: 'Hỗ trợ phí giao (shop chịu)', value: c.shippingDiscountVnd, kind: 'minus' as const },
          {
            label:
              profit && profit.coveredUnits < profit.units
                ? `Giá vốn (${count(profit.coveredUnits)}/${count(profit.units)} mẫu có giá nhập)`
                : 'Giá vốn theo giá nhập',
            value: profit?.costVnd ?? null,
            kind: 'minus' as const,
          },
          {
            label: 'Lãi gộp ước tính',
            value: profit ? profit.grossProfitVnd - c.shippingDiscountVnd : null,
            kind: 'result' as const,
          },
        ]
      : [];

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
    <CompareContext.Provider value={compared}>
      <div className="ana">
        <header className="ana-head">
          <div>
            <p className="ana-eyebrow">Thống kê & báo cáo</p>
            <h1>Shop đang bán thế nào?</h1>
            {report && (
              <p className="ana-period">
                {dayLabel(report.from)}/{report.from.slice(0, 4)} – {dayLabel(report.to)}/{report.to.slice(0, 4)}
                <span>
                  so sánh với {compared}: {dayLabel(report.previousFrom)} – {dayLabel(report.previousTo)}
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
          <div className="ana-chips" role="group" aria-label="Chọn thời gian">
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
                <Section title="Chỉ số chính" note={`So với ${compared}`}>
                  <section className="ana-kpis">
                    <Kpi
                      label="Doanh thu thuần"
                      value={money(c.netSalesVnd)}
                      now={c.netSalesVnd}
                      before={p.netSalesVnd}
                      hint="Tiền hàng sau giảm giá của đơn đặt trong thời gian đã chọn (không tính đơn huỷ)"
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
                    <Kpi
                      label="Tài khoản mới"
                      value={count(c.newCustomers)}
                      now={c.newCustomers}
                      before={p.newCustomers}
                    />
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
                </Section>

                <Section title="Sức khoẻ cửa hàng" note="Các tỉ lệ quan trọng nhất trong thời gian đã chọn, trên 100%">
                  <div className="ana-gauges">
                    <Gauge
                      value={tracked(c) ? sharePercent(c.orders, c.visitors) : null}
                      label="Chuyển đổi"
                      sub="Đơn trên lượt ghé"
                      color="#2563eb"
                    />
                    <Gauge
                      value={report.products.profit.netSalesVnd ? margin : null}
                      label="Biên lãi gộp"
                      sub="Theo giá nhập hiện tại"
                      color="#1f9d6b"
                    />
                    <Gauge
                      value={c.buyers ? sharePercent(c.returningBuyers, c.buyers) : null}
                      label="Khách quay lại"
                      sub="Trong số khách đã mua"
                      color="#7c3aed"
                    />
                    <Gauge
                      value={crm?.buyers ? sharePercent(crm.repeatBuyers, crm.buyers) : null}
                      label="Mua từ 2 lần"
                      sub="Trên mọi khách đã từng mua"
                      color="#0891b2"
                    />
                    <Gauge
                      value={c.grossSalesVnd ? sharePercent(c.discountVnd, c.grossSalesVnd) : null}
                      label="Tỉ lệ giảm giá"
                      sub="Giảm giá trên giá niêm yết"
                      color="#e3b341"
                    />
                    <Gauge
                      value={c.createdOrders ? sharePercent(c.cancelledOrders, c.createdOrders) : null}
                      label="Tỉ lệ huỷ"
                      sub="Càng thấp càng tốt"
                      color="#d64545"
                    />
                  </div>
                </Section>

                <Section title="Xu hướng" note="Doanh thu, đơn và lượt ghé theo thời gian">
                  <section className="ana-grid-2">
                    <Card title="Doanh thu theo thời gian" note={`Đường nét đứt: ${compared}`} wide>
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
                  <Card title="Đơn đặt và lượt ghé" note="Cột: đơn đặt · đường: lượt ghé shop (trục phải)">
                    <SeriesChart
                      categories={buckets}
                      series={[
                        { name: 'Đơn đặt', type: 'bar', color: '#102a43', data: report.series.map((s) => s.orders) },
                        {
                          name: 'Lượt ghé',
                          type: 'line',
                          color: '#2563eb',
                          right: true,
                          data: report.series.map((s) => s.visitors),
                        },
                      ]}
                      format={count}
                    />
                  </Card>
                </Section>

                <Section title="Tiền đi đâu" note="Từ giá niêm yết tới phần shop giữ lại">
                  <section className="ana-grid-2">
                    <Card title="Từ giá niêm yết tới lãi gộp" note="Lãi gộp ước tính theo giá nhập hiện tại">
                      <Waterfall steps={moneySteps} money={money} />
                    </Card>
                    <Card title="Doanh thu theo nhóm sản phẩm">
                      <Donut slices={report.products.categories} money={money} byAmount />
                    </Card>
                  </section>
                </Section>

                <Section title="Bán chạy và thời điểm">
                  <section className="ana-grid-2">
                    <Card
                      title="Top mẫu bán chạy"
                      action={<button onClick={() => setTab('products')}>Xem tất cả</button>}
                    >
                      <ProductList items={report.products.topBySales.slice(0, 5)} money={money} count={count} />
                    </Card>
                    <Card title="Giờ vàng chốt đơn" note="Số đơn theo thứ và giờ trong ngày">
                      <Heatmap grid={report.heatmap} />
                    </Card>
                  </section>
                </Section>

                <Section title="Khách và nguồn">
                  <section className="ana-grid-2">
                    <Card
                      title="Phân khúc khách hàng"
                      action={<button onClick={() => setTab('customers')}>Xem chi tiết</button>}
                    >
                      <Donut slices={crm?.segments ?? []} money={money} unit="khách" />
                    </Card>
                    <Card title="Nguồn khách đặt hàng" note="Theo liên kết khách bấm vào (UTM)">
                      <Donut
                        slices={report.operations.sources.map((s) => ({ ...s, label: label(s.label) }))}
                        money={money}
                      />
                    </Card>
                  </section>
                </Section>
              </>
            )}

            {tab === 'sales' && (
              <>
                <Section title="Diễn biến" note="Chọn chỉ số để xem theo thời gian">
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
                    note={`Đường nét đứt: ${compared}`}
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
                    <Kpi
                      label="Doanh thu thuần"
                      value={money(c.netSalesVnd)}
                      now={c.netSalesVnd}
                      before={p.netSalesVnd}
                    />
                    <Kpi
                      label="Đã giao"
                      value={money(c.deliveredSalesVnd)}
                      sub={`${count(c.deliveredOrders)} đơn · ${count(c.deliveredUnits)} mẫu`}
                      now={c.deliveredSalesVnd}
                      before={p.deliveredSalesVnd}
                    />
                  </section>
                </Section>

                <Section title="Doanh thu chi tiết" note="Doanh thu được tạo nên thế nào trong từng ngày">
                  <section className="ana-grid-2">
                    <Card
                      title="Giá niêm yết, giảm giá và doanh thu thuần"
                      note="Xanh: shop thu về · vàng: giảm giá · hồng: hỗ trợ phí giao"
                    >
                      <SeriesChart
                        categories={buckets}
                        series={[
                          {
                            name: 'Doanh thu thuần',
                            type: 'bar',
                            color: '#1f9d6b',
                            data: report.series.map((s) => s.netSalesVnd),
                          },
                          {
                            name: 'Giảm giá',
                            type: 'bar',
                            color: '#e3b341',
                            data: report.series.map((s) => s.discountVnd),
                          },
                          {
                            name: 'Hỗ trợ phí giao',
                            type: 'bar',
                            color: '#db2777',
                            data: report.series.map((s) => s.shippingDiscountVnd),
                          },
                        ]}
                        format={shortMoney}
                      />
                    </Card>
                    <Card
                      title="Doanh thu và giá trị đơn trung bình"
                      note="Cột: doanh thu · đường: giá trị đơn trung bình (trục phải)"
                    >
                      <SeriesChart
                        categories={buckets}
                        series={[
                          {
                            name: 'Doanh thu thuần',
                            type: 'bar',
                            color: '#102a43',
                            data: report.series.map((s) => s.netSalesVnd),
                          },
                          {
                            name: 'Giá trị đơn TB',
                            type: 'line',
                            color: '#e3b341',
                            right: true,
                            data: report.series.map((s) => (s.orders ? Math.round(s.netSalesVnd / s.orders) : 0)),
                          },
                        ]}
                        format={shortMoney}
                      />
                    </Card>
                  </section>
                  <section className="ana-grid-2">
                    <Card title="Doanh thu luỹ kế" note={`Cộng dồn từ ngày đầu, so với ${compared}`}>
                      <SeriesChart
                        categories={buckets}
                        series={[
                          {
                            name: 'Ngày đã chọn',
                            type: 'area',
                            color: '#1f9d6b',
                            data: running(report.series.map((s) => s.netSalesVnd)),
                          },
                          {
                            name: capitalize(compared),
                            type: 'line',
                            color: '#94a3b8',
                            dashed: true,
                            data: running(report.previousSeries.map((s) => s.netSalesVnd)),
                          },
                        ]}
                        format={shortMoney}
                      />
                    </Card>
                    <Card title="Đơn thành công và đơn huỷ" note="Theo ngày đặt đơn">
                      <SeriesChart
                        categories={buckets}
                        series={[
                          {
                            name: 'Đơn giữ lại',
                            type: 'bar',
                            color: '#102a43',
                            data: report.series.map((s) => s.orders),
                          },
                          {
                            name: 'Đơn huỷ',
                            type: 'bar',
                            color: '#d64545',
                            data: report.series.map((s) => s.cancelledOrders),
                          },
                        ]}
                        format={count}
                      />
                    </Card>
                  </section>
                </Section>

                <Section title="Khi nào khách mua" note="Giờ Việt Nam">
                  <section className="ana-grid-2">
                    <Card title="Theo thứ trong tuần" note="Cột: doanh thu · đường: số đơn (trục phải)">
                      <SeriesChart
                        categories={WEEKDAYS}
                        series={[
                          {
                            name: 'Doanh thu thuần',
                            type: 'bar',
                            color: '#1f9d6b',
                            data: report.sales.byWeekday.map((s) => s.netSalesVnd),
                          },
                          {
                            name: 'Số đơn',
                            type: 'line',
                            color: '#102a43',
                            right: true,
                            data: report.sales.byWeekday.map((s) => s.orders),
                          },
                        ]}
                        format={shortMoney}
                        formatRight={count}
                      />
                    </Card>
                    <Card title="Theo giờ trong ngày" note="Cột: số đơn · đường: doanh thu (trục phải)">
                      <SeriesChart
                        categories={Array.from({ length: 24 }, (_, hour) => `${hour}h`)}
                        series={[
                          {
                            name: 'Số đơn',
                            type: 'bar',
                            color: '#2563eb',
                            data: report.sales.byHour.map((s) => s.orders),
                          },
                          {
                            name: 'Doanh thu thuần',
                            type: 'line',
                            color: '#1f9d6b',
                            right: true,
                            data: report.sales.byHour.map((s) => s.netSalesVnd),
                          },
                        ]}
                        format={count}
                        formatRight={shortMoney}
                      />
                    </Card>
                  </section>
                  <Card title="Bản đồ giờ chốt đơn" note="Số đơn theo thứ và giờ trong ngày">
                    <Heatmap grid={report.heatmap} />
                  </Card>
                </Section>

                <Section title="Đơn hàng trông thế nào" note="Giá trị và số mẫu trong mỗi đơn">
                  <section className="ana-grid-2">
                    <Card title="Đơn theo giá trị" note="Tiền hàng sau giảm giá của mỗi đơn">
                      <Bars slices={report.sales.orderValueBands} format={count} unit="đơn" />
                    </Card>
                    <Card title="Số mẫu trong mỗi đơn">
                      <Donut slices={report.sales.itemsPerOrder} money={money} />
                    </Card>
                  </section>
                  <section className="ana-kpis is-compact">
                    <Kpi
                      label="Mẫu mỗi đơn"
                      value={
                        c.orders ? (c.units / c.orders).toLocaleString('vi-VN', { maximumFractionDigits: 2 }) : '—'
                      }
                      sub={`${count(c.units)} mẫu trong ${count(c.orders)} đơn`}
                    />
                    <Kpi
                      label="Giá trung bình một mẫu"
                      value={money(c.units ? c.netSalesVnd / c.units : null)}
                      sub="Doanh thu thuần chia số mẫu"
                    />
                    <Kpi
                      label="Phí giao thu của khách"
                      value={money(report.sales.shippingFeeVnd)}
                      sub="Trên các đơn đã đặt"
                    />
                    <Kpi
                      label="Khách mua trung bình mỗi ngày"
                      value={(
                        report.series.reduce((a, s) => a + s.buyers, 0) / Math.max(1, report.series.length)
                      ).toLocaleString('vi-VN', { maximumFractionDigits: 1 })}
                      sub={`Trong ${count(report.days)} ngày đã chọn`}
                    />
                  </section>
                </Section>

                <Section title="Bảng số liệu">
                  <Card title={report.granularity === 'day' ? 'Chi tiết từng ngày' : 'Chi tiết từng tháng'}>
                    <div className="ana-table-wrap">
                      <table className="ana-table">
                        <thead>
                          <tr>
                            <th>{report.granularity === 'day' ? 'Ngày' : 'Tháng'}</th>
                            <th>Doanh thu thuần</th>
                            <th>Giá niêm yết</th>
                            <th>Giảm giá</th>
                            <th>Đơn</th>
                            <th>Đơn huỷ</th>
                            <th>Mẫu</th>
                            <th>Khách mua</th>
                            <th>Lượt ghé</th>
                            <th>Lượt xem</th>
                            <th>Thêm giỏ</th>
                            <th>Tài khoản mới</th>
                          </tr>
                        </thead>
                        <tbody>
                          {[...report.series].reverse().map((point) => (
                            <tr key={point.key} className={point.orders ? '' : 'is-quiet'}>
                              <td>{dayLabel(point.key)}</td>
                              <td>{money(point.netSalesVnd)}</td>
                              <td>{money(point.grossSalesVnd)}</td>
                              <td>{money(point.discountVnd)}</td>
                              <td>{count(point.orders)}</td>
                              <td>{count(point.cancelledOrders)}</td>
                              <td>{count(point.units)}</td>
                              <td>{count(point.buyers)}</td>
                              <td>{count(point.visitors)}</td>
                              <td>{count(point.productViews)}</td>
                              <td>{count(point.cartAdds)}</td>
                              <td>{count(point.newAccounts)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </Card>
                </Section>
              </>
            )}

            {tab === 'products' && (
              <>
                <Section title="Kho và lãi" note="Tồn kho hiện tại; lãi gộp theo giá nhập hiện tại">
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
                          ? `Biên ${margin.toLocaleString('vi-VN')}% · theo giá nhập hiện tại`
                          : 'Theo giá nhập hiện tại'
                      }
                      hint={`${report.products.profit.coveredUnits}/${report.products.profit.units} sản phẩm bán ra có giá nhập`}
                    />
                  </section>
                  <section className="ana-grid-3">
                    <Card title="Còn hàng và hết hàng" note="Mẫu đang đăng bán">
                      <Donut
                        slices={[
                          { label: 'Còn hàng', value: report.products.stock.inStock },
                          { label: 'Hết hàng', value: report.products.stock.outOfStock },
                        ].filter((slice) => slice.value > 0)}
                        money={money}
                        unit="mẫu"
                      />
                    </Card>
                    <Card title="Tuổi hàng tồn" note="Số mẫu còn hàng theo số ngày kể từ khi đăng">
                      <Bars slices={report.products.stockAge} format={count} unit="mẫu" />
                    </Card>
                    <Card title="Vốn tồn theo nhóm" note="Theo giá nhập">
                      <Bars slices={report.products.stockByCategory} format={money} byAmount />
                    </Card>
                  </section>
                </Section>

                <Section title="Bán chạy" note="Doanh thu đã trừ giảm giá">
                  <Card
                    title="Bảng xếp hạng mẫu bán chạy"
                    note="Doanh thu đã trừ giảm giá; lãi gộp theo giá nhập hiện tại"
                  >
                    <ProductTable items={report.products.topBySales} money={money} count={count} mode="sold" />
                  </Card>
                  <section className="ana-grid-2">
                    <Card title="Doanh thu theo nhóm" note="Ô càng lớn, nhóm mang về càng nhiều tiền">
                      <Treemap slices={report.products.categories} format={shortMoney} />
                    </Card>
                    <Card title="Lãi gộp theo nhóm" note="Chỉ các mẫu có giá nhập">
                      <Bars slices={report.products.categoryProfit} format={money} byAmount />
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
                </Section>

                <Section title="Khách quan tâm gì" note="Lượt xem, thêm giỏ và thả tim trong thời gian đã chọn">
                  <Card
                    title="Bản đồ quan tâm"
                    note="Mỗi chấm là một mẫu: càng sang phải càng được xem nhiều, càng lên cao càng bán được nhiều, chấm to là được thêm giỏ nhiều. Góc dưới bên phải: xem nhiều mà chưa bán."
                  >
                    <InterestMap points={report.products.interestMap} />
                  </Card>
                  <Card
                    title="Hết hàng nhưng khách vẫn quan tâm"
                    note="Gợi ý nhập lại: khách vẫn xem, thêm giỏ hoặc thả tim trong thời gian này"
                  >
                    {report.products.restock.length ? (
                      <ProductTable items={report.products.restock} money={money} count={count} mode="restock" />
                    ) : (
                      <p className="ana-muted">Không có mẫu hết hàng nào được hỏi trong thời gian này.</p>
                    )}
                  </Card>
                  <Card
                    title="Còn hàng, được xem nhiều nhưng chưa bán"
                    note="Khách quan tâm, cần đẩy thêm: ảnh, giá, ưu đãi"
                  >
                    {report.products.viewedNotSold.length ? (
                      <ProductTable items={report.products.viewedNotSold} money={money} count={count} mode="interest" />
                    ) : (
                      <p className="ana-muted">Chưa có mẫu nào như vậy trong thời gian này.</p>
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
                        <p className="ana-muted">Chưa có lượt thả tim trong thời gian này.</p>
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
                      <Funnel
                        steps={[
                          ['Lượt hiện', report.products.recommendations.impressions],
                          ['Lượt bấm', report.products.recommendations.clicks],
                          ['Thêm vào giỏ', report.products.recommendations.cartAdds],
                        ]}
                        format={count}
                      />
                    </Card>
                  </section>
                </Section>

                <Section title="Giá và tình trạng">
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
                </Section>
              </>
            )}
            {tab === 'customers' && (
              <>
                <Section title="Khách theo thời gian" note="Khách mua và tài khoản mới mỗi ngày">
                  <section className="ana-grid-2">
                    <Card title="Khách mua và tài khoản mới" wide>
                      <SeriesChart
                        categories={buckets}
                        series={[
                          {
                            name: 'Khách mua',
                            type: 'bar',
                            color: '#1f9d6b',
                            data: report.series.map((s) => s.buyers),
                          },
                          {
                            name: 'Tài khoản mới',
                            type: 'line',
                            color: '#2563eb',
                            data: report.series.map((s) => s.newAccounts),
                          },
                        ]}
                        format={count}
                      />
                    </Card>
                    <Card title="Khách mới và khách quay lại" note="Trong số khách đã mua">
                      <Donut
                        slices={[
                          { label: 'Mua lần đầu', value: c.buyers - c.returningBuyers },
                          { label: 'Quay lại', value: c.returningBuyers },
                        ].filter((slice) => slice.value > 0)}
                        money={money}
                        unit="khách"
                      />
                    </Card>
                  </section>
                </Section>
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
                  <Kpi
                    label="Tài khoản mới"
                    value={count(c.newCustomers)}
                    now={c.newCustomers}
                    before={p.newCustomers}
                  />
                </section>
                {crm && <CustomerSummary report={report} crm={crm} money={money} count={count} label={label} />}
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
                      <p className="ana-muted">Chưa có đơn trong thời gian này.</p>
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
                    <p className="ana-muted">Không có khách nào bỏ dở thanh toán trong thời gian này.</p>
                  )}
                </Card>
                <Card title="Đánh giá sản phẩm">
                  <p className="ana-big">
                    {c.ratingAverage === null ? '—' : `${c.ratingAverage.toLocaleString('vi-VN')}★`}
                    <small>{count(c.reviews)} đánh giá mới</small>
                  </p>
                </Card>
                {crm && <CustomerDeepDive report={report} crm={crm} money={money} count={count} label={label} />}
              </>
            )}

            {tab === 'promotions' && (
              <>
                <Section title="Tổng quan ưu đãi" note={`So với ${compared}`}>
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
                </Section>

                <Section title="Diễn biến giảm giá" note="Bao nhiêu tiền ưu đãi đã chi mỗi ngày">
                  <Card
                    title="Giảm giá theo thời gian"
                    note="Cột: giảm giá và hỗ trợ phí giao · đường: tỉ lệ giảm trên giá niêm yết (trục phải)"
                  >
                    <SeriesChart
                      categories={buckets}
                      series={[
                        {
                          name: 'Giảm giá trên đơn',
                          type: 'bar',
                          color: '#e3b341',
                          data: report.series.map((s) => s.discountVnd),
                        },
                        {
                          name: 'Hỗ trợ phí giao',
                          type: 'bar',
                          color: '#db2777',
                          data: report.series.map((s) => s.shippingDiscountVnd),
                        },
                        {
                          name: 'Tỉ lệ giảm (%)',
                          type: 'line',
                          color: '#102a43',
                          right: true,
                          data: report.series.map((s) => sharePercent(s.discountVnd, s.grossSalesVnd)),
                        },
                      ]}
                      format={shortMoney}
                      formatRight={(value) => `${value.toLocaleString('vi-VN', { maximumFractionDigits: 1 })}%`}
                    />
                  </Card>
                </Section>

                <Section title="Nguồn ưu đãi và mã">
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
                        <>
                          <Bars
                            slices={report.promotions.codes.map((code) => ({
                              label: code.code,
                              value: code.orders,
                              amountVnd: code.discountVnd,
                            }))}
                            format={money}
                            byAmount
                          />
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
                        </>
                      ) : (
                        <p className="ana-muted">Chưa có mã nào được dùng.</p>
                      )}
                    </Card>
                  </section>
                </Section>

                <Section
                  title="Ưu đãi có kéo đơn không"
                  note="Đơn có dùng ưu đãi (giá thành viên, mã, hỗ trợ phí giao, điểm) so với đơn trả giá gốc"
                >
                  <section className="ana-grid-2">
                    <Card title="Có ưu đãi và giá gốc">
                      <Compare
                        left="Có ưu đãi"
                        right="Giá gốc"
                        rows={[
                          {
                            label: 'Số đơn',
                            a: report.promotions.withDiscount.orders,
                            b: report.promotions.withoutDiscount.orders,
                            format: count,
                          },
                          {
                            label: 'Doanh thu thuần',
                            a: report.promotions.withDiscount.netSalesVnd,
                            b: report.promotions.withoutDiscount.netSalesVnd,
                            format: (v) => money(v),
                          },
                          {
                            label: 'Giá trị đơn TB',
                            a: avg(report.promotions.withDiscount.netSalesVnd, report.promotions.withDiscount.orders),
                            b: avg(
                              report.promotions.withoutDiscount.netSalesVnd,
                              report.promotions.withoutDiscount.orders,
                            ),
                            format: (v) => money(v),
                          },
                          {
                            label: 'Mẫu mỗi đơn',
                            a: avg(report.promotions.withDiscount.units, report.promotions.withDiscount.orders, 10),
                            b: avg(
                              report.promotions.withoutDiscount.units,
                              report.promotions.withoutDiscount.orders,
                              10,
                            ),
                            format: (v) => v.toLocaleString('vi-VN', { maximumFractionDigits: 1 }),
                          },
                        ]}
                      />
                    </Card>
                    <Card
                      title="Điểm thành viên"
                      note="Điểm được cộng, đã dùng trong thời gian đã chọn và điểm khách đang giữ"
                    >
                      <Bars
                        slices={[
                          { label: 'Được cộng', value: report.customers.points.earned },
                          { label: 'Đã dùng', value: report.customers.points.used },
                          { label: 'Khách đang giữ', value: report.customers.points.outstanding },
                        ]}
                        format={count}
                        unit="điểm"
                      />
                    </Card>
                  </section>
                </Section>
              </>
            )}

            {tab === 'operations' && (
              <>
                <Section title="Tốc độ xử lý" note="Từ lúc khách đặt tới lúc shop xác nhận và lúc khách nhận hàng">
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
                    <Card title="Thời gian xác nhận đơn">
                      <Bars slices={report.operations.confirmBands} format={count} unit="đơn" />
                    </Card>
                    <Card title="Thời gian giao tới khách" note="Đơn giao xong trong thời gian đã chọn">
                      <Bars slices={report.operations.deliveryBands} format={count} unit="đơn" />
                    </Card>
                  </section>
                </Section>

                <Section title="Trạng thái đơn" note="Tình trạng hiện tại của các đơn đặt trong thời gian đã chọn">
                  <section className="ana-grid-3">
                    <Card title="Trạng thái đơn">
                      <Donut
                        slices={report.operations.statuses.map((s) => ({ ...s, label: label(s.label) }))}
                        money={money}
                      />
                    </Card>
                    <Card title="Thanh toán">
                      <Donut
                        slices={report.operations.paymentStatuses.map((s) => ({ ...s, label: label(s.label) }))}
                        money={money}
                      />
                    </Card>
                    <Card title="Ai trả phí giao">
                      <Donut
                        slices={report.operations.shippingPayers.map((s) => ({ ...s, label: label(s.label) }))}
                        money={money}
                      />
                    </Card>
                  </section>
                  <Card title="Đơn thành công và đơn huỷ theo ngày">
                    <SeriesChart
                      categories={buckets}
                      series={[
                        {
                          name: 'Đơn giữ lại',
                          type: 'bar',
                          color: '#102a43',
                          data: report.series.map((s) => s.orders),
                        },
                        {
                          name: 'Đơn huỷ',
                          type: 'bar',
                          color: '#d64545',
                          data: report.series.map((s) => s.cancelledOrders),
                        },
                      ]}
                      format={count}
                    />
                  </Card>
                </Section>

                <Section title="Giao nhận và thanh toán">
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
                </Section>

                <Section title="Nguồn và kênh">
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
                </Section>

                <Section title="Huỷ, trả hàng và tìm kiếm">
                  <section className="ana-grid-3">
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
                        <p className="ana-muted">Không có đơn huỷ trong thời gian này.</p>
                      )}
                    </Card>
                    <Card title="Yêu cầu trả hàng">
                      {report.operations.returnStatuses.length ? (
                        <Bars
                          slices={report.operations.returnStatuses.map((s) => ({
                            ...s,
                            label: label(`return.${s.label}`),
                          }))}
                          format={count}
                        />
                      ) : (
                        <p className="ana-muted">Không có yêu cầu trả hàng trong thời gian này.</p>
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
                        <p className="ana-muted">Chưa có lượt tìm kiếm trong thời gian này.</p>
                      )}
                    </Card>
                  </section>
                </Section>
              </>
            )}
          </div>
        )}
      </div>
    </CompareContext.Provider>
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
  const compared = useContext(CompareContext);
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
      tickAmount: Math.min(8, report.series.length),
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
          Ngày đã chọn
        </li>
        <li>
          <i className="is-before" />
          {capitalize(compared)}
        </li>
      </ul>
      <ApexChart
        type="area"
        height={tall ? 360 : 280}
        width="100%"
        options={options}
        series={[
          { name: 'Ngày đã chọn', data: report.series.map((point) => point[metric]) },
          { name: capitalize(compared), data: report.previousSeries.map((point) => point[metric]) },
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
  if (!items.length) return <p className="ana-muted">Chưa có đơn trong thời gian này.</p>;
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
  if (!items.length) return <p className="ana-muted">Chưa có đơn trong thời gian này.</p>;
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
