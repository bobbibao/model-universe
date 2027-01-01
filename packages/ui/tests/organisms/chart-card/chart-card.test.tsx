import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
  BarChartCard,
  CHART_COLORS,
  CHART_BAD,
  ChartCard,
  DonutChartCard,
  LineChartCard,
  SeriesChartCard,
  type IChartRendererProps,
} from '../../../src/organisms/chart-card/chart-card';

const captureChartProps = vi.fn<(props: IChartRendererProps) => void>();

const MockApexChart = (props: IChartRendererProps) => {
  captureChartProps(props);
  return <div data-testid="mock-apex-chart" data-chart-type={props.type} data-height={String(props.height ?? '')} />;
};

describe('ChartCard', () => {
  it('renders title, subtitle, headerAction, and children', () => {
    render(
      <ChartCard
        title="Doanh thu tháng"
        subtitle="Tổng đơn hoàn tất"
        headerAction={<button type="button">Xuất</button>}
      >
        <div>Chart content</div>
      </ChartCard>,
    );

    expect(screen.getByRole('heading', { level: 3, name: 'Doanh thu tháng' })).toBeInTheDocument();
    expect(screen.getByText('Tổng đơn hoàn tất')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Xuất' })).toBeInTheDocument();
    expect(screen.getByText('Chart content')).toBeInTheDocument();
  });

  it('renders loading Spinner and custom empty state', () => {
    const { rerender } = render(
      <ChartCard title="Biểu đồ" isLoading loadingLabel="Đang tải">
        <div>Hidden</div>
      </ChartCard>,
    );

    expect(screen.getByRole('status', { name: 'Đang tải' })).toBeInTheDocument();
    expect(screen.queryByText('Hidden')).not.toBeInTheDocument();

    rerender(
      <ChartCard title="Biểu đồ" isEmpty emptyLabel="Chưa có giao dịch">
        <div>Hidden</div>
      </ChartCard>,
    );

    expect(screen.getByText('Chưa có giao dịch')).toBeInTheDocument();
    expect(screen.queryByText('Hidden')).not.toBeInTheDocument();
  });
});

describe('LineChartCard', () => {
  it('draws a straight line in the color that leads, with locale-aware default formatters', () => {
    captureChartProps.mockReset();

    render(
      <LineChartCard
        title="Xu hướng doanh thu"
        categories={['T1', 'T2']}
        seriesName="Doanh thu"
        values={[1000, 2500]}
        locale="en"
        chartComponent={MockApexChart}
      />,
    );

    const chart = screen.getByTestId('mock-apex-chart');
    expect(chart).toHaveAttribute('data-chart-type', 'area');
    expect(chart).toHaveAttribute('data-height', '300');

    const call = captureChartProps.mock.calls[0]?.[0];
    expect(call).toBeDefined();
    expect(call?.options.chart?.fontFamily).toBe('inherit');
    expect(call?.options.colors).toEqual([CHART_COLORS[0]]);
    expect(call?.options.stroke?.curve).toBe('straight');
    expect(call?.options.fill?.type).toBe('solid');
    expect(call?.series).toEqual([{ name: 'Doanh thu', data: [1000, 2500] }]);

    const tooltipFormatter = call?.options.tooltip?.y;
    expect(tooltipFormatter && !Array.isArray(tooltipFormatter) ? tooltipFormatter.formatter?.(1200) : '').toBe(
      (1200).toLocaleString('en-GB'),
    );
  });

  it('renders empty state when values are empty', () => {
    render(
      <LineChartCard
        title="Xu hướng"
        categories={[]}
        seriesName="Doanh thu"
        values={[]}
        emptyLabel="Trống"
        chartComponent={MockApexChart}
      />,
    );

    expect(screen.getByText('Trống')).toBeInTheDocument();
    expect(screen.queryByTestId('mock-apex-chart')).not.toBeInTheDocument();
  });
});

describe('BarChartCard', () => {
  it('supports horizontal layout and shouldShowValues dataLabels', () => {
    captureChartProps.mockReset();

    render(
      <BarChartCard
        title="Top sản phẩm"
        categories={['HG', 'RG']}
        seriesName="Số lượng"
        values={[12, 24]}
        isHorizontal
        shouldShowValues
        color={CHART_COLORS[2]}
        height={360}
        formatValue={(value) => `${value} hộp`}
        chartComponent={MockApexChart}
      />,
    );

    const chart = screen.getByTestId('mock-apex-chart');
    expect(chart).toHaveAttribute('data-chart-type', 'bar');
    expect(chart).toHaveAttribute('data-height', '360');

    const call = captureChartProps.mock.calls[0]?.[0];
    expect(call?.options.plotOptions?.bar?.horizontal).toBe(true);
    expect(call?.options.dataLabels?.enabled).toBe(true);
    expect(
      call?.options.dataLabels?.formatter?.(24, {
        seriesIndex: 0,
        dataPointIndex: 0,
        w: { config: {}, globals: {} },
      }),
    ).toBe('24 hộp');
    expect(call?.options.colors).toEqual([CHART_COLORS[2]]);
  });
});

describe('DonutChartCard', () => {
  it('renders donut/pie chart and treats all-zero values as empty', () => {
    captureChartProps.mockReset();

    const { rerender } = render(
      <DonutChartCard
        title="Trạng thái"
        labels={['Đã giao', 'Đang giao']}
        values={[80, 20]}
        type="pie"
        chartComponent={MockApexChart}
      />,
    );

    const chart = screen.getByTestId('mock-apex-chart');
    expect(chart).toHaveAttribute('data-chart-type', 'pie');
    const call = captureChartProps.mock.calls[0]?.[0];
    expect(call?.options.colors).toEqual([...CHART_COLORS]);
    expect(call?.series).toEqual([80, 20]);

    rerender(
      <DonutChartCard
        title="Trạng thái"
        labels={['Đã giao', 'Đang giao']}
        values={[0, 0]}
        emptyLabel="Không có đơn"
        chartComponent={MockApexChart}
      />,
    );

    expect(screen.getByText('Không có đơn')).toBeInTheDocument();
    expect(screen.queryByTestId('mock-apex-chart')).not.toBeInTheDocument();
  });
});

describe('chart values and loading', () => {
  it('shows nothing for a gap in the data', () => {
    captureChartProps.mockClear();
    render(
      <BarChartCard
        title="Doanh thu"
        categories={['T1']}
        seriesName="VND"
        values={[1]}
        shouldShowValues
        formatValue={(value) => `${value} ₫`}
        chartComponent={MockApexChart}
      />,
    );
    const options = captureChartProps.mock.lastCall?.[0].options;
    const tooltip = options?.tooltip?.y;
    if (tooltip === undefined || Array.isArray(tooltip) || tooltip.formatter === undefined) {
      throw new Error('The chart has no tooltip formatter');
    }
    // ApexCharts sends null for a gap, although its types say number.
    expect(tooltip.formatter(null as unknown as number)).toBe('');
    expect(tooltip.formatter(5)).toBe('5 ₫');
  });

  it('says so when the chart library cannot be loaded', async () => {
    vi.doMock('react-apexcharts', () => {
      throw new Error('offline');
    });
    render(<LineChartCard title="Doanh thu" categories={['T1']} seriesName="VND" values={[1]} />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Không tải được biểu đồ');
    vi.doUnmock('react-apexcharts');
  });
});

describe('SeriesChartCard', () => {
  const orders = { name: 'Đơn', type: 'bar', values: [2, 3] } as const;
  const sales = { name: 'Doanh thu', type: 'line', values: [10, 20], isOnRight: true } as const;

  it('draws bars and a line on an axis of its own', () => {
    render(
      <SeriesChartCard
        title="Theo giờ"
        categories={['8h', '9h']}
        series={[orders, sales]}
        formatValue={(value) => `${value} đơn`}
        formatRightValue={(value) => `${value} đ`}
        chartComponent={MockApexChart}
      />,
    );
    const { type, options, series } = captureChartProps.mock.lastCall?.[0] ?? {};
    expect(type).toBe('bar');
    expect(series).toEqual([
      { name: 'Đơn', type: 'bar', data: [2, 3] },
      { name: 'Doanh thu', type: 'line', data: [10, 20] },
    ]);
    const axes = [options?.yaxis].flat();
    expect(axes.map((axis) => [axis?.seriesName, axis?.show, axis?.opposite])).toEqual([
      ['Đơn', true, false],
      ['Doanh thu', true, true],
    ]);
  });

  it('takes soft colors for bars and dark ones for lines, unless a series has its own', () => {
    render(
      <SeriesChartCard
        title="Theo ngày"
        categories={['1', '2']}
        series={[orders, { ...orders, name: 'Hủy', color: CHART_BAD }, sales]}
        chartComponent={MockApexChart}
      />,
    );
    expect(captureChartProps.mock.lastCall?.[0].options.colors).toEqual([CHART_COLORS[1], CHART_BAD, CHART_COLORS[0]]);
  });

  it('lets each bar grow once for the values it shows, and none for who wants no motion', () => {
    const animate = vi.fn();
    const show = (values: readonly number[]) => (
      <SeriesChartCard
        title="Theo ngày"
        categories={['1', '2']}
        series={[{ ...orders, values }]}
        chartComponent={MockApexChart}
      />
    );
    const chart = document.createElement('div');
    chart.innerHTML =
      '<svg><g class="apexcharts-bar-series"><g class="apexcharts-series"><path class="apexcharts-bar-area"/><path class="apexcharts-bar-area"/></g></g></svg>';
    for (const bar of chart.querySelectorAll('path')) Object.assign(bar, { animate });
    // The types of the library leave out what it hands over here.
    const draw = () => {
      const events = captureChartProps.mock.lastCall?.[0].options.chart?.events;
      (events?.updated as unknown as (drawn: { el: Element }) => void)({ el: chart });
    };
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    const { rerender } = render(show([2, 3]));
    draw();
    expect(animate).not.toHaveBeenCalled();

    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    rerender(show([4, 5]));
    draw();
    draw();
    expect(animate).toHaveBeenCalledTimes(2);
    vi.unstubAllGlobals();
  });

  it('says so when nothing happened', () => {
    render(<SeriesChartCard title="Theo giờ" categories={['8h']} series={[{ ...orders, values: [0] }]} />);
    expect(screen.getByText('Chưa có dữ liệu')).toBeInTheDocument();
  });
});
