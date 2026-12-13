// Building blocks of the statistics page: cards, figures with their change, donuts and bar lists.
import type { ApexOptions } from 'apexcharts';
import { ApexChart } from '@/components/Charts/ChartCard';
import { changePercent, sharePercent, type Slice } from '@/shared/analytics';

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
