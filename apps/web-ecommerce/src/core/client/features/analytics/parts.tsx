// Building blocks of the statistics page: cards, figures with their change, donuts and bar lists.
import { createContext, useContext } from 'react';
import type { ApexOptions } from 'apexcharts';
import { ApexChart } from '@/components/Charts/ChartCard';
import { changePercent, sharePercent, type Slice } from '@/shared/analytics';

// What the figures are compared with, in plain words ("30 ngày liền trước"); set once by the page.
export const CompareContext = createContext('những ngày liền trước');

// "30 ngày liền trước", or "ngày liền trước" for a single day.
export const previousName = (days: number) => (days <= 1 ? 'ngày liền trước' : `${days} ngày liền trước`);

export const PALETTE = ['#102a43', '#1f9d6b', '#e3b341', '#2563eb', '#db2777', '#7c3aed', '#0891b2', '#94a3b8'];

export function Card({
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
export function Kpi({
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
  const compared = useContext(CompareContext);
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
              `Mới, ${compared} chưa có`
            ) : (
              `Chưa có số liệu ${compared} để so`
            )
          ) : (
            <>
              <span aria-hidden="true">{change >= 0 ? '↑' : '↓'}</span>
              {Math.abs(change).toLocaleString('vi-VN', { maximumFractionDigits: 1 })}% so với {compared}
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

// `unit` names what a slice counts (orders by default).
export function Donut({
  slices,
  money,
  byAmount,
  unit = 'đơn',
}: {
  slices: Slice[];
  money: (value: number) => string;
  byAmount?: boolean;
  unit?: string;
}) {
  if (!slices.length) return <p className="ana-muted">Chưa có số liệu trong thời gian đã chọn.</p>;
  const values = slices.map((slice) => (byAmount ? (slice.amountVnd ?? 0) : slice.value));
  const total = values.reduce((a, b) => a + b, 0);
  const options: ApexOptions = {
    labels: slices.map((slice) => slice.label),
    colors: PALETTE,
    legend: { show: false },
    dataLabels: { enabled: false },
    stroke: { width: 2 },
    plotOptions: { pie: { donut: { size: '68%' } } },
    tooltip: { y: { formatter: (value) => (byAmount ? money(value) : `${value} ${unit}`) } },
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
                : `${slice.value} ${unit}${slice.amountVnd ? ` · ${money(slice.amountVnd)}` : ''}`}
            </small>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function Bars({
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
  if (!slices.length) return <p className="ana-muted">Chưa có số liệu trong thời gian đã chọn.</p>;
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

const AXIS = { colors: '#8a99a8' };
const GRID = { borderColor: 'rgba(148,163,184,0.2)', strokeDashArray: 4 };
const BASE = { toolbar: { show: false }, zoom: { enabled: false }, fontFamily: 'inherit', animations: { speed: 400 } };

// A titled group of cards, so each subject reads as one block.
export function Section({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  return (
    <section className="ana-section">
      <header>
        <h2>{title}</h2>
        {note && <p>{note}</p>}
      </header>
      <div className="ana-section-body">{children}</div>
    </section>
  );
}

export type ChartSeries = {
  name: string;
  data: number[];
  type?: 'bar' | 'line' | 'area';
  color: string;
  // Series on the right axis (a second unit: orders against money).
  right?: boolean;
  dashed?: boolean;
};

// Bars, lines and areas over shared categories, with up to two value axes and an own legend.
export function SeriesChart({
  categories,
  series,
  format,
  formatRight,
  height = 280,
  horizontal,
}: {
  categories: string[];
  series: ChartSeries[];
  format: (value: number) => string;
  formatRight?: (value: number) => string;
  height?: number;
  horizontal?: boolean;
}) {
  if (!series.some((item) => item.data.some((value) => value)))
    return <p className="ana-muted">Chưa có số liệu trong thời gian đã chọn.</p>;
  const right = series.some((item) => item.right);
  // Bar charts draw every category label: keep about ten so they never run into each other (the tooltip names all).
  const step = horizontal ? 1 : Math.max(1, Math.ceil(categories.length / 10));
  const shown = categories.map((name, index) => (index % step === 0 ? name : ''));
  const leftName = series.find((item) => !item.right)?.name;
  const rightName = series.find((item) => item.right)?.name;
  const options: ApexOptions = {
    // Bars are drawn side by side and without animation: stacked or animated bars render upside down in Safari.
    chart: { ...BASE, animations: { enabled: !series.some((item) => item.type === 'bar') } },
    colors: series.map((item) => item.color),
    stroke: {
      curve: 'smooth',
      width: series.map((item) => (item.type === 'bar' ? 0 : item.dashed ? 2 : 3)),
      dashArray: series.map((item) => (item.dashed ? 5 : 0)),
    },
    fill: {
      opacity: series.map((item) => (item.type === 'area' ? 0.18 : 1)),
    },
    plotOptions: { bar: { borderRadius: 4, columnWidth: '58%', barHeight: '62%', horizontal } },
    dataLabels: { enabled: false },
    legend: { show: false },
    grid: GRID,
    xaxis: {
      categories: shown,
      tickAmount: undefined,
      labels: {
        rotate: 0,
        hideOverlappingLabels: false,
        style: AXIS,
        formatter: horizontal ? (value: string) => format(Number(value)) : undefined,
      },
      axisBorder: { show: false },
      axisTicks: { show: false },
    },
    yaxis: horizontal
      ? { labels: { style: AXIS, maxWidth: 160 } }
      : right
        ? [
            { seriesName: leftName, labels: { formatter: (v) => format(v), style: AXIS } },
            ...series.slice(1).map((item) =>
              item.right
                ? {
                    seriesName: rightName,
                    opposite: true,
                    labels: { formatter: (v: number) => (formatRight ?? format)(v), style: AXIS },
                  }
                : { seriesName: leftName, show: false },
            ),
          ]
        : { labels: { formatter: (v) => format(v), style: AXIS } },
    tooltip: {
      shared: true,
      intersect: false,
      x: { formatter: (_value, context) => categories[context?.dataPointIndex ?? 0] ?? '' },
      y: series.map((item) => ({ formatter: (v: number) => (item.right ? (formatRight ?? format) : format)(v) })),
    },
  };
  return (
    <div className="ana-chart">
      <ul className="ana-legend" aria-hidden="true">
        {series.map((item) => (
          <li key={item.name}>
            <i
              style={{
                background: item.color,
                height: item.type === 'bar' ? 10 : 3,
                width: item.type === 'bar' ? 10 : 16,
              }}
            />
            {item.name}
          </li>
        ))}
      </ul>
      <ApexChart
        type={series.some((item) => item.type === 'bar') ? 'bar' : 'line'}
        height={height}
        width="100%"
        options={options}
        series={series.map((item) =>
          series.every((other) => other.type === 'bar')
            ? { name: item.name, data: item.data }
            : { name: item.name, type: item.type ?? 'line', data: item.data },
        )}
      />
    </div>
  );
}

// One rate out of 100 as a ring, with what it means under it.
export function Gauge({
  value,
  label,
  sub,
  color,
}: {
  value: number | null;
  label: string;
  sub: string;
  color: string;
}) {
  const options: ApexOptions = {
    chart: { ...BASE, sparkline: { enabled: true } },
    colors: [color],
    plotOptions: {
      radialBar: {
        hollow: { size: '62%' },
        track: { background: 'rgba(148,163,184,0.18)' },
        dataLabels: {
          name: { show: false },
          value: {
            offsetY: 6,
            fontSize: '20px',
            fontWeight: 600,
            formatter: () => (value === null ? '—' : `${value.toLocaleString('vi-VN', { maximumFractionDigits: 1 })}%`),
          },
        },
      },
    },
    stroke: { lineCap: 'round' },
  };
  return (
    <figure className="ana-gauge">
      <ApexChart type="radialBar" height={150} options={options} series={[Math.max(0, Math.min(100, value ?? 0))]} />
      <figcaption>
        <b>{label}</b>
        <small>{sub}</small>
      </figcaption>
    </figure>
  );
}

// Areas sized by value: where the money comes from at a glance.
export function Treemap({ slices, format }: { slices: Slice[]; format: (value: number) => string }) {
  const data = slices.filter((slice) => (slice.amountVnd ?? 0) > 0);
  if (!data.length) return <p className="ana-muted">Chưa có số liệu trong thời gian đã chọn.</p>;
  const options: ApexOptions = {
    chart: BASE,
    colors: PALETTE,
    legend: { show: false },
    plotOptions: { treemap: { distributed: true, enableShades: false } },
    dataLabels: {
      enabled: true,
      style: { fontSize: '13px', fontWeight: 500 },
      formatter: (text, op) => [String(text), format(op.value)] as unknown as string,
    },
    tooltip: { y: { formatter: (value) => format(value) } },
  };
  return (
    <ApexChart
      type="treemap"
      height={300}
      width="100%"
      options={options}
      series={[{ data: data.map((slice) => ({ x: slice.label, y: slice.amountVnd ?? 0 })) }]}
    />
  );
}

// Each point a product: views across, units sold up, bubble size the cart adds.
export function InterestMap({
  points,
}: {
  points: { name: string; views: number; units: number; cartAdds: number; stock: number }[];
}) {
  if (!points.length) return <p className="ana-muted">Chưa có lượt xem hay đơn trong thời gian đã chọn.</p>;
  const group = (inStock: boolean) =>
    points
      .filter((point) => point.stock > 0 === inStock)
      .map((point) => ({ x: point.views, y: point.units, z: Math.max(1, point.cartAdds), name: point.name }));
  const options: ApexOptions = {
    chart: BASE,
    colors: ['#1f9d6b', '#94a3b8'],
    legend: { show: false },
    dataLabels: { enabled: false },
    fill: { opacity: 0.7 },
    grid: GRID,
    plotOptions: { bubble: { minBubbleRadius: 5, maxBubbleRadius: 22 } },
    xaxis: {
      type: 'numeric',
      title: { text: 'Lượt xem', style: { color: '#8a99a8', fontWeight: 400 } },
      labels: { style: AXIS, formatter: (value) => String(Math.round(Number(value))) },
      tickAmount: 6,
    },
    yaxis: {
      title: { text: 'Đã bán', style: { color: '#8a99a8', fontWeight: 400 } },
      labels: { style: AXIS, formatter: (value) => String(Math.round(value)) },
      min: 0,
      forceNiceScale: true,
    },
    tooltip: {
      custom: ({ seriesIndex, dataPointIndex, w }) => {
        const point = w.config.series[seriesIndex].data[dataPointIndex] as {
          x: number;
          y: number;
          z: number;
          name: string;
        };
        const safe = point.name.replace(/[<>&]/g, '');
        return `<div class="ana-tip"><b>${safe}</b><span>${point.x} lượt xem · ${point.y} đã bán · ${point.z} thêm giỏ</span></div>`;
      },
    },
  };
  return (
    <div className="ana-chart">
      <ul className="ana-legend" aria-hidden="true">
        <li>
          <i style={{ background: '#1f9d6b', width: 10, height: 10, borderRadius: 5 }} />
          Còn hàng
        </li>
        <li>
          <i style={{ background: '#94a3b8', width: 10, height: 10, borderRadius: 5 }} />
          Hết hàng
        </li>
      </ul>
      <ApexChart
        type="bubble"
        height={340}
        width="100%"
        options={options}
        series={[
          { name: 'Còn hàng', data: group(true) },
          { name: 'Hết hàng', data: group(false) },
        ]}
      />
    </div>
  );
}

// From the list price to what is kept: each step a bar, deductions in red.
export function Waterfall({
  steps,
  money,
}: {
  steps: { label: string; value: number | null; kind: 'total' | 'minus' | 'result' }[];
  money: (value: number | null | undefined) => string;
}) {
  const top = Math.max(...steps.map((step) => Math.abs(step.value ?? 0)), 1);
  return (
    <ul className="ana-waterfall">
      {steps.map((step) => (
        <li key={step.label} className={`is-${step.kind}`}>
          <span>{step.label}</span>
          <b>
            {step.kind === 'minus' && step.value ? '−' : ''}
            {money(step.value)}
          </b>
          <i style={{ width: `${Math.max(1, (Math.abs(step.value ?? 0) / top) * 100)}%` }} />
        </li>
      ))}
    </ul>
  );
}

// Two halves side by side (with discounts against full price): each figure as paired bars.
export function Compare({
  left,
  right,
  rows,
}: {
  left: string;
  right: string;
  rows: { label: string; a: number; b: number; format: (value: number) => string }[];
}) {
  return (
    <div className="ana-compare">
      <ul className="ana-legend" aria-hidden="true">
        <li>
          <i style={{ background: '#1f9d6b', width: 10, height: 10 }} />
          {left}
        </li>
        <li>
          <i style={{ background: '#94a3b8', width: 10, height: 10 }} />
          {right}
        </li>
      </ul>
      {rows.map((row) => {
        const top = Math.max(row.a, row.b, 1);
        return (
          <div key={row.label} className="ana-compare-row">
            <span>{row.label}</span>
            <div>
              <i className="is-a" style={{ width: `${(row.a / top) * 100}%` }} />
              <b>{row.format(row.a)}</b>
            </div>
            <div>
              <i className="is-b" style={{ width: `${(row.b / top) * 100}%` }} />
              <b>{row.format(row.b)}</b>
            </div>
          </div>
        );
      })}
    </div>
  );
}
