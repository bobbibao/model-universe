'use client';

import type { ApexOptions } from 'apexcharts';
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentType, type JSX, type ReactNode } from 'react';
import { Skeleton } from '../../atoms/skeleton';
import { cn } from '../../lib/cn';
import type { UiLocale } from '../../lib/format-vnd';
import { EASE_MU, wantsStillness } from '../../lib/motion';

/** The tokens, so that a chart follows the palette and the dark mode by itself. */
export const CHART_COLORS = [
  'var(--color-lead)',
  'var(--color-mist-sky)',
  'var(--color-mist-haze)',
  'var(--color-gold)',
  'var(--color-mist-steel)',
  'var(--color-mist-line)',
] as const;
/** For what should not have happened, as a cancelled order. */
export const CHART_BAD = 'var(--color-danger)';
/** Wide shapes are soft, and the line that runs over them is dark. */
const BAR_COLORS = [CHART_COLORS[1], CHART_COLORS[2], CHART_COLORS[3], CHART_COLORS[4]] as const;
const LINE_COLORS = [CHART_COLORS[0], CHART_COLORS[4], CHART_COLORS[3]] as const;

const CHART_FAILED_LABEL = 'Không tải được biểu đồ. Vui lòng tải lại trang.';

export type ChartType = 'line' | 'area' | 'bar' | 'pie' | 'donut';

export interface IChartRendererProps {
  readonly type: ChartType;
  readonly options: ApexOptions;
  readonly series: NonNullable<ApexOptions['series']>;
  readonly height?: number | string | undefined;
  readonly width?: number | string | undefined;
}

export type ChartRendererComponent = ComponentType<IChartRendererProps>;

const resolveChartComponent = (mod: unknown): ChartRendererComponent | null => {
  if (typeof mod === 'function') {
    return mod as ChartRendererComponent;
  }
  if (typeof mod === 'object' && mod !== null && 'default' in mod) {
    const defaultExport = (mod as { readonly default: unknown }).default;
    if (typeof defaultExport === 'function') {
      return defaultExport as ChartRendererComponent;
    }
    if (typeof defaultExport === 'object' && defaultExport !== null && 'default' in defaultExport) {
      const nestedDefault = (defaultExport as { readonly default: unknown }).default;
      if (typeof nestedDefault === 'function') {
        return nestedDefault as ChartRendererComponent;
      }
    }
  }
  return null;
};

/** Lines where the chart will stand, so that nothing jumps when it comes. */
const ChartSkeleton = ({ label }: { readonly label: string }): JSX.Element => (
  <div role="status" aria-label={label} className="flex size-full flex-col justify-between py-3">
    {['w-full', 'w-11/12', 'w-full', 'w-10/12', 'w-full'].map((width, index) => (
      <Skeleton key={index} tone="mist" shape="pill" className={cn('h-2.5', width)} />
    ))}
  </div>
);

interface ILazyApexChartProps extends IChartRendererProps {
  readonly chartComponent?: ChartRendererComponent | undefined;
  readonly loadingLabel?: string | undefined;
}

// ApexCharts and its React wrapper stay on 4.7.0 and 1.7.0, their last MIT versions. Later ones need a paid licence.
const LazyApexChart = ({
  type,
  options,
  series,
  height,
  width,
  chartComponent: providedChart,
  loadingLabel = 'Đang tải biểu đồ',
}: ILazyApexChartProps): JSX.Element => {
  const [LoadedChart, setLoadedChart] = useState<ChartRendererComponent | null>(null);
  const [hasFailed, setHasFailed] = useState(false);

  useEffect(() => {
    if (providedChart !== undefined) {
      return;
    }
    let isCancelled = false;
    void import('react-apexcharts')
      .then((mod) => {
        if (isCancelled) {
          return;
        }
        const resolved = resolveChartComponent(mod);
        setLoadedChart(() => resolved);
        setHasFailed(resolved === null);
      })
      .catch(() => {
        if (!isCancelled) {
          setHasFailed(true);
        }
      });

    return () => {
      isCancelled = true;
    };
  }, [providedChart]);

  const ActiveChart = providedChart ?? LoadedChart;

  if (ActiveChart === null && hasFailed) {
    return (
      <p role="alert" className="flex h-60 items-center justify-center text-sm text-mist-muted">
        {CHART_FAILED_LABEL}
      </p>
    );
  }
  if (ActiveChart === null) {
    return (
      <div
        className="flex h-60 items-center justify-center"
        style={height !== undefined ? { height } : undefined}
        aria-busy="true"
      >
        <ChartSkeleton label={loadingLabel} />
      </div>
    );
  }

  return <ActiveChart type={type} options={options} series={series} height={height} width={width} />;
};

// ApexCharts passes null for a gap in the data, although its types say number.
const createValueFormatter =
  (locale: UiLocale, formatValue?: (value: number) => string): ((value: number) => string) =>
  (value) => {
    if (!Number.isFinite(value)) {
      return '';
    }
    return formatValue?.(value) ?? value.toLocaleString(locale === 'en' ? 'en-GB' : 'vi-VN');
  };

const MIST_SHADE = 'var(--color-mist-shade)';
const MIST_CARD = 'var(--color-mist-card)';

/** The drawing library moves its shapes by script, out of reach of the rule in the stylesheet. */
const softMotion = (): NonNullable<NonNullable<ApexOptions['chart']>['animations']> => {
  if (wantsStillness()) return { enabled: false };
  return {
    ...{ enabled: true, speed: 620, animateGradually: { enabled: true, delay: 90 } },
    dynamicAnimation: { speed: 420 },
  };
};

const DRAW_MS = 1000;

const drawLines = (chart: Element, selector: string): void => {
  for (const line of chart.querySelectorAll(selector)) {
    if (typeof line.animate !== 'function') return;
    // Room around it for the round points at its ends.
    line.animate([{ clipPath: 'inset(-20% 100% -20% -5%)' }, { clipPath: 'inset(-20% -5% -20% -5%)' }], {
      duration: DRAW_MS,
      easing: EASE_MU,
    });
  }
};

/** Draws the line from its first day to its last, whenever it shows other values; the axes stay where they are. */
const useDrawnLine = (values: readonly (number | null)[]): ((chart: { readonly el?: unknown }) => void) => {
  const shown = JSON.stringify(values);
  const [wanted, drawn] = [useRef(shown), useRef<string>(undefined)];
  useEffect(() => {
    wanted.current = shown;
  }, [shown, wanted]);
  return useCallback(
    ({ el }) => {
      // The library also draws again when the window changes its size.
      if (drawn.current === wanted.current || !(el instanceof Element)) return;
      drawn.current = wanted.current;
      if (wantsStillness()) return;
      drawLines(el, '.apexcharts-area-series');
    },
    [drawn, wanted],
  );
};

const GROW_MS = 700;
const BAR_STEP_MS = 22;
/** The last of many bars still starts soon. */
const MAX_BARS_DELAY_MS = 420;

/** Lets the bars grow out of their axis one after the other, whenever they show other values. */
const useGrownBars = (values: unknown, isHorizontal = false): ((chart: { readonly el?: unknown }) => void) => {
  const shown = JSON.stringify(values);
  const [wanted, drawn] = [useRef(shown), useRef<string>(undefined)];
  useEffect(() => {
    wanted.current = shown;
  }, [shown, wanted]);
  return useCallback(
    ({ el }) => {
      if (drawn.current === wanted.current || !(el instanceof Element)) return;
      drawn.current = wanted.current;
      if (wantsStillness()) return;
      const flat = isHorizontal ? 'scaleX(0)' : 'scaleY(0)';
      for (const group of el.querySelectorAll('.apexcharts-bar-series .apexcharts-series')) {
        [...group.querySelectorAll<SVGElement>('.apexcharts-bar-area')].forEach((bar, index) => {
          if (typeof bar.animate !== 'function') return;
          bar.style.transformBox = 'fill-box';
          bar.style.transformOrigin = isHorizontal ? 'left' : 'bottom';
          bar.animate([{ transform: flat }, { transform: 'none' }], {
            ...{ duration: GROW_MS, easing: EASE_MU, fill: 'backwards' },
            delay: Math.min(index * BAR_STEP_MS, MAX_BARS_DELAY_MS),
          });
        });
      }
      drawLines(el, '.apexcharts-line-series');
    },
    [drawn, isHorizontal, wanted],
  );
};

/** Points where something happened, and those alone between two gaps, which no line would show. */
const notablePoints = (values: readonly (number | null)[]): readonly number[] =>
  values.flatMap((value, index) => {
    if (value === null) return [];
    const isAlone = (values[index - 1] ?? null) === null && (values[index + 1] ?? null) === null;
    return value !== 0 || isAlone ? [index] : [];
  });

const COMPARISON_COLOR = CHART_COLORS[4];

/** More dates than this on the axis of a line run into each other. */
const MAX_AXIS_STEPS = 8;
const LEGEND = { position: 'top', horizontalAlign: 'left', markers: { size: 5, strokeWidth: 0 } } as const;

// ApexCharts draws its words in one dark gray, which nobody can read on a dark card.
const CHART_LOOK = [
  '[&_.apexcharts-gridline]:stroke-mist-line [&_.apexcharts-legend-text]:text-mist-muted!',
  '[&_.apexcharts-xaxis-label]:fill-mist-muted [&_.apexcharts-yaxis-label]:fill-mist-muted',
  '[&_.apexcharts-tooltip]:rounded-control! [&_.apexcharts-tooltip]:border-mist-line!',
  '[&_.apexcharts-tooltip]:bg-mist-bright! [&_.apexcharts-tooltip]:text-mist-ink [&_.apexcharts-tooltip]:shadow-mu-md!',
  '[&_.apexcharts-tooltip-title]:border-mist-line! [&_.apexcharts-tooltip-title]:bg-mist-card!',
  '[&_.apexcharts-xaxistooltip]:hidden',
].join(' ');

export interface IChartCardProps {
  readonly title: string;
  readonly subtitle?: string | undefined;
  readonly headerAction?: ReactNode | undefined;
  readonly className?: string | undefined;
  readonly isLoading?: boolean | undefined;
  readonly isEmpty?: boolean | undefined;
  readonly emptyLabel?: string | undefined;
  readonly loadingLabel?: string | undefined;
  readonly children: ReactNode;
}

export const ChartCard = ({
  title,
  subtitle,
  headerAction,
  className,
  isLoading = false,
  isEmpty = false,
  emptyLabel = 'Chưa có dữ liệu',
  loadingLabel = 'Đang tải biểu đồ',
  children,
}: IChartCardProps): JSX.Element => (
  <section className={cn('flex min-w-0 flex-col rounded-mist bg-mist-card p-5 text-mist-ink sm:p-6', className)}>
    <div className="flex flex-wrap items-start justify-between gap-3">
      {/* A wide action goes below the title instead of squeezing it. */}
      <div className="min-w-0 flex-[1_1_14rem]">
        <h3 className="text-lg font-semibold tracking-tight text-mist-ink">{title}</h3>
        {subtitle !== undefined ? <p className="mt-1 text-sm text-mist-muted">{subtitle}</p> : null}
      </div>
      {headerAction !== undefined ? <div className="max-w-full">{headerAction}</div> : null}
    </div>

    <div className={cn('mt-4 flex grow flex-col', CHART_LOOK)}>
      {isLoading ? (
        <div className="flex h-60 items-center justify-center" aria-busy="true">
          <ChartSkeleton label={loadingLabel} />
        </div>
      ) : isEmpty ? (
        <p className="flex min-h-28 grow items-center justify-center text-sm text-mist-muted">{emptyLabel}</p>
      ) : (
        children
      )}
    </div>
  </section>
);

interface IRoomProps {
  readonly height: number;
  readonly isFilling: boolean;
  readonly children: (height: number | string) => ReactNode;
}

const Room = ({ height, isFilling, children }: IRoomProps): ReactNode =>
  isFilling ? (
    // The drawing stands free in its room: in the flow it would hold the card open at its old height.
    <div className="relative grow" style={{ minHeight: height }}>
      <div className="absolute inset-0">{children('100%')}</div>
    </div>
  ) : (
    children(height)
  );

export interface ILineChartCardProps {
  readonly title: string;
  readonly subtitle?: string | undefined;
  readonly headerAction?: ReactNode | undefined;
  readonly categories: readonly string[];
  readonly seriesName: string;
  /** `null` leaves a gap: nobody knows the value, which is not the same as 0. */
  readonly values: readonly (number | null)[];
  /** The same measure at another time, as a dashed line without points; one value for each category. */
  readonly comparison?: { readonly name: string; readonly values: readonly (number | null)[] } | undefined;
  readonly color?: string | undefined;
  readonly isLoading?: boolean | undefined;
  readonly locale?: UiLocale | undefined;
  readonly formatValue?: ((value: number) => string) | undefined;
  readonly height?: number | undefined;
  /** As high as the room its card has, and never lower than `height`. */
  readonly isFilling?: boolean | undefined;
  readonly emptyLabel?: string | undefined;
  readonly loadingLabel?: string | undefined;
  readonly className?: string | undefined;
  readonly chartComponent?: ChartRendererComponent | undefined;
}

export const LineChartCard = ({
  title,
  subtitle,
  headerAction,
  categories,
  seriesName,
  values,
  comparison,
  color = CHART_COLORS[0],
  isLoading = false,
  locale = 'vi',
  formatValue,
  height = 300,
  isFilling = false,
  emptyLabel,
  loadingLabel,
  className,
  chartComponent,
}: ILineChartCardProps): JSX.Element => {
  const formatter = useMemo(() => createValueFormatter(locale, formatValue), [formatValue, locale]);

  const hasComparison = comparison !== undefined;
  const drawLine = useDrawnLine(values);
  const options = useMemo<ApexOptions>(
    () => ({
      chart: {
        fontFamily: 'inherit',
        animations: { enabled: false },
        events: { mounted: drawLine, updated: drawLine },
        toolbar: { show: false },
        zoom: { enabled: false, allowMouseWheelZoom: false },
      },
      colors: hasComparison ? [color, COMPARISON_COLOR] : [color],
      // Money does not curve below zero between two days.
      stroke: {
        ...{ curve: 'straight', lineCap: 'round' },
        ...(hasComparison ? { width: [2.5, 2], dashArray: [0, 6] } : { width: 2.5 }),
      },
      // Nothing is filled below the line of the other time.
      fill: { type: 'solid', colors: hasComparison ? [MIST_SHADE, 'transparent'] : [MIST_SHADE] },
      dataLabels: { enabled: false },
      markers: {
        ...{ size: 0, colors: [MIST_CARD], strokeColors: color, strokeWidth: 2.5, hover: { size: 5 } },
        discrete: notablePoints(values).map((dataPointIndex) => ({
          ...{ seriesIndex: 0, dataPointIndex, size: 4, fillColor: MIST_CARD, strokeColor: color },
        })),
      },
      legend: { ...LEGEND, show: hasComparison },
      xaxis: {
        ...{ categories: [...categories], tickAmount: Math.min(categories.length - 1, MAX_AXIS_STEPS) },
        ...{ labels: { rotate: 0, hideOverlappingLabels: true }, axisBorder: { show: false } },
        ...{ axisTicks: { show: false }, tooltip: { enabled: false } },
      },
      yaxis: { labels: { formatter } },
      tooltip: { y: { formatter } },
    }),
    [categories, color, drawLine, formatter, hasComparison, values],
  );

  const series = useMemo(
    () => [
      { name: seriesName, data: [...values] },
      ...(comparison ? [{ name: comparison.name, data: [...comparison.values] }] : []),
    ],
    [comparison, seriesName, values],
  );

  const chart = (chartHeight: number | string): ReactNode => (
    <LazyApexChart
      type="area"
      options={options}
      series={series}
      height={chartHeight}
      chartComponent={chartComponent}
      loadingLabel={loadingLabel}
    />
  );

  return (
    <ChartCard
      title={title}
      subtitle={subtitle}
      headerAction={headerAction}
      isLoading={isLoading}
      isEmpty={!isLoading && values.length === 0}
      emptyLabel={emptyLabel}
      loadingLabel={loadingLabel}
      className={className}
    >
      <Room height={height} isFilling={isFilling}>
        {chart}
      </Room>
    </ChartCard>
  );
};

export interface IBarChartCardProps {
  readonly title: string;
  readonly subtitle?: string | undefined;
  readonly headerAction?: ReactNode | undefined;
  readonly categories: readonly string[];
  readonly seriesName: string;
  readonly values: readonly number[];
  readonly isHorizontal?: boolean | undefined;
  readonly color?: string | undefined;
  readonly isLoading?: boolean | undefined;
  readonly locale?: UiLocale | undefined;
  readonly formatValue?: ((value: number) => string) | undefined;
  readonly height?: number | undefined;
  readonly shouldShowValues?: boolean | undefined;
  readonly emptyLabel?: string | undefined;
  readonly loadingLabel?: string | undefined;
  readonly className?: string | undefined;
  readonly chartComponent?: ChartRendererComponent | undefined;
}

export const BarChartCard = ({
  title,
  subtitle,
  headerAction,
  categories,
  seriesName,
  values,
  isHorizontal = false,
  color = BAR_COLORS[0],
  isLoading = false,
  locale = 'vi',
  formatValue,
  height = 340,
  shouldShowValues = false,
  emptyLabel,
  loadingLabel,
  className,
  chartComponent,
}: IBarChartCardProps): JSX.Element => {
  const formatter = useMemo(() => createValueFormatter(locale, formatValue), [formatValue, locale]);

  const growBars = useGrownBars(values, isHorizontal);
  const options = useMemo<ApexOptions>(
    () => ({
      chart: {
        fontFamily: 'inherit',
        animations: { enabled: false },
        events: { mounted: growBars, updated: growBars },
        toolbar: { show: false },
        zoom: { enabled: false },
      },
      colors: [color],
      plotOptions: {
        bar: {
          horizontal: isHorizontal,
          borderRadius: 7,
          barHeight: '46%',
          columnWidth: '50%',
        },
      },
      dataLabels: shouldShowValues
        ? {
            enabled: true,
            formatter: (value) => (typeof value === 'number' ? formatter(value) : ''),
            style: { fontSize: '12px' },
          }
        : { enabled: false },
      xaxis: {
        categories: [...categories],
        labels: isHorizontal ? { formatter: (value) => formatter(Number(value)) } : {},
      },
      yaxis: {
        labels: isHorizontal ? { maxWidth: 220 } : { formatter },
      },
      tooltip: { y: { formatter } },
    }),
    [categories, color, formatter, growBars, isHorizontal, shouldShowValues],
  );

  const series = useMemo(() => [{ name: seriesName, data: [...values] }], [seriesName, values]);

  return (
    <ChartCard
      title={title}
      subtitle={subtitle}
      headerAction={headerAction}
      isLoading={isLoading}
      isEmpty={!isLoading && values.length === 0}
      emptyLabel={emptyLabel}
      loadingLabel={loadingLabel}
      className={className}
    >
      <LazyApexChart
        type="bar"
        options={options}
        series={series}
        height={height}
        chartComponent={chartComponent}
        loadingLabel={loadingLabel}
      />
    </ChartCard>
  );
};

export interface IChartSeries {
  readonly name: string;
  readonly type: 'bar' | 'line';
  readonly values: readonly number[];
  readonly color?: string | undefined;
  /** Another unit than the others, on an axis of its own at the right. */
  readonly isOnRight?: boolean | undefined;
  /** The same measure at another time. */
  readonly isDashed?: boolean | undefined;
}

export interface ISeriesChartCardProps {
  readonly title: string;
  readonly subtitle?: string | undefined;
  readonly headerAction?: ReactNode | undefined;
  readonly categories: readonly string[];
  readonly series: readonly IChartSeries[];
  readonly formatValue?: ((value: number) => string) | undefined;
  /** For the series at the right; without it they are written as the others. */
  readonly formatRightValue?: ((value: number) => string) | undefined;
  readonly locale?: UiLocale | undefined;
  readonly height?: number | undefined;
  /** As high as the room its card has, and never lower than `height`. */
  readonly isFilling?: boolean | undefined;
  readonly emptyLabel?: string | undefined;
  readonly loadingLabel?: string | undefined;
  readonly className?: string | undefined;
  readonly chartComponent?: ChartRendererComponent | undefined;
}

const colorsOf = (series: readonly IChartSeries[]): string[] =>
  series.map(({ type, color }, index) => {
    const nth = series.slice(0, index).filter((other) => other.type === type).length;
    const colors = type === 'line' ? LINE_COLORS : BAR_COLORS;
    return color ?? colors[nth % colors.length] ?? CHART_COLORS[0];
  });

/** Bars take a label each, which run into each other beyond this. */
const MAX_BAR_LABELS = 10;
const PHONE_PX = 640;

/** Several measures over the same categories, as bars and lines, with a second axis for another unit. */
export const SeriesChartCard = ({
  title,
  subtitle,
  headerAction,
  categories,
  series,
  formatValue,
  formatRightValue,
  locale = 'vi',
  height = 280,
  isFilling = false,
  emptyLabel,
  loadingLabel,
  className,
  chartComponent,
}: ISeriesChartCardProps): JSX.Element => {
  const growBars = useGrownBars(series.map(({ values }) => values));
  const options = useMemo<ApexOptions>(() => {
    const left = createValueFormatter(locale, formatValue);
    const right = createValueFormatter(locale, formatRightValue ?? formatValue);
    const nameOn = (isOnRight: boolean) => series.find((item) => (item.isOnRight ?? false) === isOnRight)?.name;
    const hasBothAxes = nameOn(true) !== undefined;
    // An axis is drawn once for each side; the other series of that side only point to it.
    const axisOf = ({ name, isOnRight = false }: IChartSeries) => ({
      seriesName: nameOn(isOnRight) ?? name,
      show: name === nameOn(isOnRight),
      opposite: isOnRight,
      labels: { formatter: isOnRight ? right : left },
    });
    const step = Math.max(1, Math.ceil(categories.length / MAX_BAR_LABELS));
    return {
      chart: {
        fontFamily: 'inherit',
        animations: { enabled: false },
        events: { mounted: growBars, updated: growBars },
        toolbar: { show: false },
        zoom: { enabled: false },
      },
      colors: colorsOf(series),
      stroke: {
        ...{ curve: 'straight', lineCap: 'round' },
        width: series.map(({ type, isDashed }) => (type === 'bar' ? 0 : isDashed ? 2 : 2.5)),
        dashArray: series.map(({ isDashed }) => (isDashed ? 6 : 0)),
      },
      fill: { type: 'solid', opacity: 1 },
      plotOptions: { bar: { borderRadius: 5, borderRadiusApplication: 'end', columnWidth: '56%' } },
      dataLabels: { enabled: false },
      legend: LEGEND,
      xaxis: {
        categories: categories.map((category, index) => (index % step === 0 ? category : '')),
        labels: { rotate: 0, hideOverlappingLabels: false },
        axisTicks: { show: false },
        axisBorder: { show: false },
      },
      // Half as many labels fit on a phone.
      responsive: [
        {
          breakpoint: PHONE_PX,
          options: {
            xaxis: { categories: categories.map((category, index) => (index % (step * 2) === 0 ? category : '')) },
          },
        },
      ],
      yaxis: hasBothAxes ? series.map(axisOf) : { labels: { formatter: left } },
      tooltip: {
        ...{ shared: true, intersect: false },
        x: {
          formatter: (_value, context?: { readonly dataPointIndex?: number }) =>
            categories[context?.dataPointIndex ?? 0] ?? '',
        },
        y: series.map(({ isOnRight }) => ({ formatter: isOnRight ? right : left })),
      },
    };
  }, [categories, formatRightValue, formatValue, growBars, locale, series]);

  const data = useMemo(() => {
    const isMixed = series.some(({ type }) => type !== series[0]?.type);
    return series.map(({ name, type, values }) => ({ name, data: [...values], ...(isMixed && { type }) }));
  }, [series]);

  return (
    <ChartCard
      title={title}
      subtitle={subtitle}
      headerAction={headerAction}
      isEmpty={series.every(({ values }) => values.every((value) => value === 0))}
      emptyLabel={emptyLabel}
      loadingLabel={loadingLabel}
      className={className}
    >
      <Room height={height} isFilling={isFilling}>
        {(chartHeight) => (
          <LazyApexChart
            type={series.some(({ type }) => type === 'bar') ? 'bar' : 'line'}
            options={options}
            series={data}
            height={chartHeight}
            chartComponent={chartComponent}
            loadingLabel={loadingLabel}
          />
        )}
      </Room>
    </ChartCard>
  );
};

export const DONUT_CHART_TYPES = ['donut', 'pie'] as const;
export type DonutChartType = (typeof DONUT_CHART_TYPES)[number];

export interface IDonutChartCardProps {
  /** What stands in the hole; the legend then is up to the page, in `children`. */
  readonly center?: ReactNode | undefined;
  readonly children?: ReactNode | undefined;
  readonly title: string;
  readonly subtitle?: string | undefined;
  readonly headerAction?: ReactNode | undefined;
  readonly labels: readonly string[];
  readonly values: readonly number[];
  readonly isLoading?: boolean | undefined;
  readonly type?: DonutChartType | undefined;
  readonly colors?: readonly string[] | undefined;
  readonly locale?: UiLocale | undefined;
  readonly formatValue?: ((value: number) => string) | undefined;
  readonly height?: number | undefined;
  readonly emptyLabel?: string | undefined;
  readonly loadingLabel?: string | undefined;
  readonly className?: string | undefined;
  readonly chartComponent?: ChartRendererComponent | undefined;
}

export const DonutChartCard = ({
  center,
  children,
  title,
  subtitle,
  headerAction,
  labels,
  values,
  isLoading = false,
  type = 'donut',
  colors,
  locale = 'vi',
  formatValue,
  height = 320,
  emptyLabel,
  loadingLabel,
  className,
  chartComponent,
}: IDonutChartCardProps): JSX.Element => {
  const formatter = useMemo(() => createValueFormatter(locale, formatValue), [formatValue, locale]);

  const hasCenter = center !== undefined;
  const options = useMemo<ApexOptions>(
    () => ({
      chart: { fontFamily: 'inherit', animations: softMotion() },
      colors: [...(colors ?? CHART_COLORS)],
      labels: [...labels],
      legend: {
        ...{ position: 'bottom', show: !hasCenter, markers: LEGEND.markers },
        formatter: (name: string, context?: { readonly seriesIndex: number }) =>
          `${name}: ${formatter(values[context?.seriesIndex ?? 0] ?? 0)}`,
      },
      dataLabels: { enabled: false },
      stroke: { width: 4, colors: [MIST_CARD] },
      plotOptions: { pie: { expandOnClick: false, donut: { size: '70%', background: 'transparent' } } },
      tooltip: { y: { formatter } },
    }),
    [colors, formatter, hasCenter, labels, values],
  );

  const series = useMemo(() => [...values], [values]);
  const isAllZeroOrEmpty = values.length === 0 || values.every((value) => value === 0);

  return (
    <ChartCard
      title={title}
      subtitle={subtitle}
      headerAction={headerAction}
      isLoading={isLoading}
      isEmpty={!isLoading && isAllZeroOrEmpty}
      emptyLabel={emptyLabel}
      loadingLabel={loadingLabel}
      className={className}
    >
      <div className="relative">
        <LazyApexChart
          type={type}
          options={options}
          series={series}
          height={height}
          chartComponent={chartComponent}
          loadingLabel={loadingLabel}
        />
        {hasCenter ? (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
            {center}
          </div>
        ) : null}
      </div>
      {children}
    </ChartCard>
  );
};
