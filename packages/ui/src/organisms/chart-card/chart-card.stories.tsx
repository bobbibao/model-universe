import type { Meta, StoryObj } from '@storybook/react-vite';
import { Button } from '../../atoms/button';
import { formatCompactVnd } from '../../lib/format-vnd';
import {
  BarChartCard,
  CHART_COLORS,
  ChartCard,
  DonutChartCard,
  LineChartCard,
  type IChartRendererProps,
} from './chart-card';

const StoryChartPreview = ({ type, series, height = 300 }: IChartRendererProps) => (
  <div
    style={{ height }}
    className="flex flex-col items-center justify-center rounded-control border border-dashed border-stroke bg-gray-2 p-6 text-center text-sm text-body dark:border-strokedark dark:bg-navy-900/40 dark:text-bodydark2"
  >
    <p className="font-semibold text-ink uppercase dark:text-white">{type} chart preview</p>
    <p className="mt-1 text-xs">Series count: {Array.isArray(series) ? series.length : 0}</p>
  </div>
);

const meta = {
  title: 'Organisms/ChartCard',
  component: ChartCard,
  tags: ['autodocs'],
  args: {
    title: 'Doanh thu theo tháng',
    subtitle: 'Đơn đã hoàn tất trong 6 tháng gần nhất',
    isLoading: false,
    isEmpty: false,
    emptyLabel: 'Chưa có dữ liệu',
    children: <StoryChartPreview type="area" options={{}} series={[]} height={260} />,
  },
} satisfies Meta<typeof ChartCard>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: {
    headerAction: (
      <Button variant="secondary" size="sm">
        Xuất CSV
      </Button>
    ),
  },
};

export const MonthlyRevenueLine: Story = {
  render: () => (
    <LineChartCard
      title="Doanh thu thuần theo tháng"
      subtitle="Tính theo múi giờ Việt Nam (VND)"
      categories={['Th1', 'Th2', 'Th3', 'Th4', 'Th5', 'Th6']}
      seriesName="Doanh thu"
      values={[42_000_000, 51_500_000, 48_200_000, 64_000_000, 71_800_000, 86_400_000]}
      formatValue={(value) => formatCompactVnd(value, 'vi')}
      headerAction={
        <Button variant="ghost" size="sm">
          6 tháng
        </Button>
      }
    />
  ),
};

export const CategorySalesBar: Story = {
  render: () => (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      <BarChartCard
        title="Đơn hàng theo dòng kit"
        subtitle="Số lượng đã giao"
        categories={['HG', 'RG', 'MG', 'PG', 'Metal Build']}
        seriesName="Số đơn"
        values={[142, 98, 115, 24, 18]}
        shouldShowValues
      />
      <BarChartCard
        title="Top sản phẩm bán chạy"
        subtitle="Theo doanh thu"
        categories={['MGEX Strike Freedom', 'RG Hi-Nu Gundam', 'MG Barbatos', 'HG Aerial Rebuild']}
        seriesName="Doanh thu"
        values={[38_500_000, 29_200_000, 24_800_000, 16_400_000]}
        isHorizontal
        shouldShowValues
        color={CHART_COLORS[2]}
        formatValue={(value) => formatCompactVnd(value, 'vi')}
      />
    </div>
  ),
};

export const OrderStatusDonut: Story = {
  render: () => (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      <DonutChartCard
        title="Tỉ lệ trạng thái đơn hàng"
        subtitle="30 ngày gần nhất"
        labels={['Đã giao', 'Đang vận chuyển', 'Chờ xác nhận', 'Đã hủy']}
        values={[184, 32, 19, 8]}
      />
      <DonutChartCard
        title="Nguồn thanh toán"
        subtitle="Biểu đồ tròn"
        type="pie"
        labels={['payOS', 'Chuyển khoản', 'COD']}
        values={[120, 48, 75]}
        colors={[CHART_COLORS[2], CHART_COLORS[0], CHART_COLORS[6]]}
      />
    </div>
  ),
};

export const LoadingAndEmptyStates: Story = {
  render: () => (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      <ChartCard title="Đang tải thống kê" subtitle="Vui lòng chờ" isLoading>
        <div />
      </ChartCard>
      <ChartCard title="Lợi nhuận theo chiến dịch" subtitle="Chưa có dữ liệu" isEmpty emptyLabel="Không có số liệu">
        <div />
      </ChartCard>
    </div>
  ),
};
