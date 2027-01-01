'use client';

import type { ApexOptions } from 'apexcharts';
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentType, type JSX, type ReactNode } from 'react';
import { Skeleton } from '../../atoms/skeleton';
import { Spinner } from '../../atoms/spinner';
import { cn } from '../../lib/cn';
import type { UiLocale } from '../../lib/format-vnd';
import { EASE_MU, wantsStillness } from '../../lib/motion';

export const CHART_COLORS = [
  '#0891B2',
  '#818CF8',
  '#10B981',
  '#FB7185',
  '#38BDF8',
  '#C084FC',
  '#FBBF24',
  '#94A3B8',
] as const;

const CHART_FAILED_LABEL = 'Không tải được biểu đồ. Vui lòng tải lại trang.';

export const CHART_FONT = 'Satoshi, sans-serif';

/** `mist`: no edge, the colors of the admin site in mist blue, and a soft change from one set of values to the next. */
type ChartLook = 'paper' | 'mist';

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
  readonly look?: ChartLook | undefined;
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
  look = 'paper',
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
      <p role="alert" className="flex h-60 items-center justify-center text-sm text-body dark:text-bodydark2">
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
        {look === 'mist' ? <ChartSkeleton label={loadingLabel} /> : <Spinner size="lg" label={loadingLabel} />}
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

// The charts of the mist look take their colors from the tokens, so that they follow the dark mode by themselves.
const MIST_INK = 'var(--color-mist-ink)';
const MIST_SHADE = 'var(--color-mist-shade)';
const MIST_CARD = 'var(--color-mist-card)';
const MIST_SLICES = [
  'var(--color-mist-ink)',
  'var(--color-mist-steel)',
  'var(--color-mist-haze)',
  'var(--color-mist-line)',
] as const;

/** The drawing library moves its shapes by script, out of reach of the rule in the stylesheet. */
const softMotion = (): NonNullable<NonNullable<ApexOptions['chart']>['animations']> => {
  if (wantsStillness()) return { enabled: false };
  return { enabled: true, speed: 420, animateGradually: { enabled: false }, dynamicAnimation: { speed: 360 } };
};

const DRAW_MS = 1000;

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
      for (const line of el.querySelectorAll('.apexcharts-area-series')) {
        if (typeof line.animate !== 'function') return;
        // Room around it for the round points at its ends.
        line.animate([{ clipPath: 'inset(-20% 100% -20% -5%)' }, { clipPath: 'inset(-20% -5% -20% -5%)' }], {
          duration: DRAW_MS,
          easing: EASE_MU,
        });
      }
    },
    [drawn, wanted],
  );
};

/** Points where something happened, and those alone between two gaps, which no line would show. */
const notablePoints = (values: readonly (number | null)[]): readonly number[] =>
  values.flatMap((value, index) => {
    if (value === null) return [];
    const isAlone = (values[index - 1] ?? null) === null && (values[index + 1] ?? null) === null;
    return value !== 0 || isAlone ? [index] : [];
  });

const COMPARISON_COLOR = '#7b8794';

/** More dates than this on the axis of a line run into each other. */
const MAX_AXIS_STEPS = 12;

// ApexCharts draws its words in one dark gray, which nobody can read on a dark card.
const CHART_LOOK = [
  '[&_.apexcharts-tooltip]:text-ink',
  'dark:[&_.apexcharts-gridline]:stroke-strokedark',
  'dark:[&_.apexcharts-legend-text]:text-bodydark!',
  'dark:[&_.apexcharts-xaxis-label]:fill-bodydark dark:[&_.apexcharts-yaxis-label]:fill-bodydark',
].join(' ');

const MIST_CHART_LOOK = [
  '[&_.apexcharts-gridline]:stroke-mist-line',
  '[&_.apexcharts-xaxis-label]:fill-mist-muted [&_.apexcharts-yaxis-label]:fill-mist-muted',
  '[&_.apexcharts-tooltip]:rounded-control! [&_.apexcharts-tooltip]:border-mist-line!',
  '[&_.apexcharts-tooltip]:bg-mist-bright! [&_.apexcharts-tooltip]:text-mist-ink [&_.apexcharts-tooltip]:shadow-mu-md!',
  '[&_.apexcharts-tooltip-title]:border-mist-line! [&_.apexcharts-tooltip-title]:bg-mist-card!',
  '[&_.apexcharts-xaxistooltip]:hidden',
].join(' ');

export interface IChartCardProps {
  readonly look?: ChartLook | undefined;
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
  look = 'paper',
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
  <section
    className={cn(
      look === 'mist'
        ? 'flex flex-col rounded-mist bg-mist-card p-5 text-mist-ink sm:p-6'
        : 'rounded-card border border-stroke bg-surface px-5 pt-6 pb-5 shadow-default dark:border-strokedark dark:bg-boxdark sm:px-7',
      className,
    )}
  >
    <div className="flex flex-wrap items-start justify-between gap-3">
      {/* A wide action goes below the title instead of squeezing it. */}
      <div className={cn('min-w-0', look === 'mist' ? 'flex-[1_1_14rem]' : 'flex-1')}>
        <h3
          className={cn(
            'text-xl font-semibold',
            look === 'mist' ? 'tracking-tight text-mist-ink' : 'text-ink dark:text-white',
          )}
        >
          {title}
        </h3>
        {subtitle !== undefined ? (
          <p className={cn('mt-1 text-sm', look === 'mist' ? 'text-mist-muted' : 'text-body dark:text-bodydark2')}>
            {subtitle}
          </p>
        ) : null}
      </div>
      {headerAction !== undefined ? <div className="shrink-0">{headerAction}</div> : null}
    </div>

    <div className={cn('mt-4', look === 'mist' ? cn('flex grow flex-col', MIST_CHART_LOOK) : CHART_LOOK)}>
      {isLoading ? (
        <div className="flex h-60 items-center justify-center" aria-busy="true">
          {look === 'mist' ? <ChartSkeleton label={loadingLabel} /> : <Spinner size="lg" label={loadingLabel} />}
        </div>
      ) : isEmpty ? (
        <p
          className={cn(
            'flex items-center justify-center text-sm',
            look === 'mist' ? 'min-h-28 grow text-mist-muted' : 'h-60 text-body dark:text-bodydark2',
          )}
        >
          {emptyLabel}
        </p>
      ) : (
        children
      )}
    </div>
  </section>
);

export interface ILineChartCardProps {
  readonly look?: ChartLook | undefined;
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
  /** A `mist` chart as high as the room its card has, and never lower than `height`. */
  readonly isFilling?: boolean | undefined;
  readonly emptyLabel?: string | undefined;
  readonly loadingLabel?: string | undefined;
  readonly className?: string | undefined;
  readonly chartComponent?: ChartRendererComponent | undefined;
}

export const LineChartCard = ({
  look = 'paper',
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
  const isMist = look === 'mist';
  const drawLine = useDrawnLine(values);
  const options = useMemo<ApexOptions>(
    () => ({
      chart: {
        fontFamily: CHART_FONT,
        animations: { enabled: false },
        toolbar: { show: false },
        zoom: { enabled: false, allowMouseWheelZoom: false },
      },
      colors: [color],
      stroke: { curve: 'smooth', width: 3 },
      fill: { type: 'gradient', gradient: { opacityFrom: 0.45, opacityTo: 0.05 } },
      dataLabels: { enabled: false },
      markers: { size: 4 },
      ...(hasComparison && {
        colors: [color, COMPARISON_COLOR],
        stroke: { curve: 'smooth', width: [3, 2], dashArray: [0, 6] },
        // Nothing is filled below the line of the other time.
        fill: {
          ...{ type: ['gradient', 'solid'], opacity: [1, 0] },
          gradient: { opacityFrom: 0.45, opacityTo: 0.05 },
        },
        markers: { size: [4, 0] },
      }),
      xaxis: { categories: [...categories], tickAmount: Math.min(categories.length - 1, MAX_AXIS_STEPS) },
      yaxis: { labels: { formatter } },
      tooltip: { y: { formatter } },
      ...(isMist && {
        chart: {
          fontFamily: 'inherit',
          animations: { enabled: false },
          events: { mounted: drawLine, updated: drawLine },
          toolbar: { show: false },
          zoom: { enabled: false, allowMouseWheelZoom: false },
        },
        colors: [MIST_INK],
        // Money does not curve below zero between two days.
        stroke: { curve: 'straight', width: 2.5, lineCap: 'round' },
        fill: { type: 'solid', colors: [MIST_SHADE] },
        markers: {
          ...{ size: 0, colors: [MIST_CARD], strokeColors: MIST_INK, strokeWidth: 2.5, hover: { size: 5 } },
          discrete: notablePoints(values).map((dataPointIndex) => ({
            ...{ seriesIndex: 0, dataPointIndex, size: 4, fillColor: MIST_CARD, strokeColor: MIST_INK },
          })),
        },
        xaxis: {
          ...{ categories: [...categories], tickAmount: Math.min(categories.length - 1, 8) },
          ...{ labels: { rotate: 0, hideOverlappingLabels: true }, axisBorder: { show: false } },
          ...{ axisTicks: { show: false }, tooltip: { enabled: false } },
        },
      }),
    }),
    [categories, color, drawLine, formatter, hasComparison, isMist, values],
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
      look={look}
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
      look={look}
      title={title}
      subtitle={subtitle}
      headerAction={headerAction}
      isLoading={isLoading}
      isEmpty={!isLoading && values.length === 0}
      emptyLabel={emptyLabel}
      loadingLabel={loadingLabel}
      className={className}
    >
      {isFilling ? (
        // The drawing stands free in its room: in the flow it would hold the card open at its old height.
        <div className="relative grow" style={{ minHeight: height }}>
          <div className="absolute inset-0">{chart('100%')}</div>
        </div>
      ) : (
        chart(height)
      )}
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
  color = CHART_COLORS[0],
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

  const options = useMemo<ApexOptions>(
    () => ({
      chart: {
        fontFamily: CHART_FONT,
        animations: { enabled: false },
        toolbar: { show: false },
        zoom: { enabled: false },
      },
      colors: [color],
      plotOptions: {
        bar: {
          horizontal: isHorizontal,
          borderRadius: 3,
          barHeight: '60%',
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
    [categories, color, formatter, isHorizontal, shouldShowValues],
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
  readonly emptyLabel?: string | undefined;
  readonly loadingLabel?: string | undefined;
  readonly className?: string | undefined;
  readonly chartComponent?: ChartRendererComponent | undefined;
}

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
  emptyLabel,
  loadingLabel,
  className,
  chartComponent,
}: ISeriesChartCardProps): JSX.Element => {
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
        fontFamily: CHART_FONT,
        animations: { enabled: false },
        toolbar: { show: false },
        zoom: { enabled: false },
      },
      colors: series.map(({ color }, index) => color ?? CHART_COLORS[index % CHART_COLORS.length] ?? CHART_COLORS[0]),
      stroke: {
        curve: 'smooth',
        width: series.map(({ type, isDashed }) => (type === 'bar' ? 0 : isDashed ? 2 : 3)),
        dashArray: series.map(({ isDashed }) => (isDashed ? 6 : 0)),
      },
      fill: { type: 'solid', opacity: 1 },
      plotOptions: { bar: { borderRadius: 3, columnWidth: '58%' } },
      dataLabels: { enabled: false },
      legend: { position: 'top', horizontalAlign: 'left' },
      xaxis: {
        categories: categories.map((category, index) => (index % step === 0 ? category : '')),
        labels: { rotate: 0, hideOverlappingLabels: false },
        axisTicks: { show: false },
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
  }, [categories, formatRightValue, formatValue, locale, series]);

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
      <LazyApexChart
        type={series.some(({ type }) => type === 'bar') ? 'bar' : 'line'}
        options={options}
        series={data}
        height={height}
        chartComponent={chartComponent}
        loadingLabel={loadingLabel}
      />
    </ChartCard>
  );
};

export const DONUT_CHART_TYPES = ['donut', 'pie'] as const;
export type DonutChartType = (typeof DONUT_CHART_TYPES)[number];

export interface IDonutChartCardProps {
  readonly look?: ChartLook | undefined;
  /** What stands in the hole of a `mist` donut; its legend then is up to the page, in `children`. */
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
  look = 'paper',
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

  const options = useMemo<ApexOptions>(
    () => ({
      chart: {
        fontFamily: CHART_FONT,
        animations: { enabled: false },
      },
      colors: colors ? [...colors] : [...CHART_COLORS],
      labels: [...labels],
      legend: { position: 'bottom' },
      dataLabels: { enabled: true },
      plotOptions: {
        pie: {
          donut: { size: '60%', background: 'transparent' },
        },
      },
      tooltip: { y: { formatter } },
      ...(look === 'mist' && {
        chart: { fontFamily: 'inherit', animations: softMotion() },
        colors: colors ? [...colors] : [...MIST_SLICES],
        legend: { show: false },
        dataLabels: { enabled: false },
        stroke: { width: 4, colors: [MIST_CARD] },
        plotOptions: { pie: { expandOnClick: false, donut: { size: '70%', background: 'transparent' } } },
      }),
    }),
    [colors, formatter, labels, look],
  );

  const series = useMemo(() => [...values], [values]);
  const isAllZeroOrEmpty = values.length === 0 || values.every((value) => value === 0);

  return (
    <ChartCard
      look={look}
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
          look={look}
          type={type}
          options={options}
          series={series}
          height={height}
          chartComponent={chartComponent}
          loadingLabel={loadingLabel}
        />
        {center !== undefined ? (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
            {center}
          </div>
        ) : null}
      </div>
      {children}
    </ChartCard>
  );
};
