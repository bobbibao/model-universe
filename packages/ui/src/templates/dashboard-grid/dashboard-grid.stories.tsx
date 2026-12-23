import type { Meta, StoryObj } from '@storybook/react-vite';
import { Button } from '../../atoms/button';
import { Icon } from '../../atoms/icon';
import { StatCard } from '../../molecules/stat-card';
import { Tabs } from '../../molecules/tabs';
import { DashboardGrid, DashboardGridItem } from './dashboard-grid';

const meta = {
  title: 'Templates/DashboardGrid',
  component: DashboardGrid,
  tags: ['autodocs'],
} satisfies Meta<typeof DashboardGrid>;

export default meta;
type Story = StoryObj<typeof meta>;

export const BusinessOverview: Story = {
  args: {
    title: 'Kết quả kinh doanh',
    subtitle: 'Báo cáo tổng hợp doanh thu, dòng tiền và tỷ trọng đơn hàng theo kỳ.',
    actions: (
      <Button variant="secondary" size="sm" leadingIcon={<Icon name="refresh" size={16} />}>
        Làm mới
      </Button>
    ),
    periodBar: (
      <Tabs
        variant="pill"
        defaultValue="month"
        items={[
          { value: 'week', label: '7 ngày' },
          { value: 'month', label: 'Tháng này' },
          { value: 'quarter', label: 'Quý này' },
          { value: 'year', label: 'Năm nay' },
        ]}
      />
    ),
    kpiColumns: 4,
    kpis: (
      <>
        <StatCard
          tone="lead"
          label="Doanh thu thuần"
          amountVnd={128400000}
          changePercent={18.4}
          comparisonLabel="so với kỳ trước"
          iconName="trend"
        />
        <StatCard
          tone="navy"
          label="Tiền thu ròng"
          amountVnd={114900000}
          isCompactMoney
          changePercent={6.2}
          comparisonLabel="so với kỳ trước"
          iconName="receipt"
        />
        <StatCard
          tone="brand"
          label="Đơn đã giao"
          value="96 đơn"
          changePercent={14.3}
          comparisonLabel="so với kỳ trước"
          iconName="truck"
        />
        <StatCard
          tone="warning"
          label="Cần chú ý"
          value="12 đơn"
          detail="Chờ xác nhận hoặc thu tiền"
          iconName="clock"
        />
      </>
    ),
    children: (
      <>
        <DashboardGridItem colSpan="twoThirds">
          <section className="h-full rounded-card border border-ivory-line bg-surface p-5 shadow-mu-sm dark:border-strokedark dark:bg-boxdark">
            <h2 className="text-base font-semibold text-ink dark:text-white">Xu hướng doanh thu (8/12 cột)</h2>
            <p className="mt-2 text-sm text-ink-muted dark:text-bodydark">
              Vị trí đặt biểu đồ doanh thu theo ngày và đối chiếu dòng tiền thực thu.
            </p>
          </section>
        </DashboardGridItem>

        <DashboardGridItem colSpan="third">
          <section className="h-full rounded-card border border-ivory-line bg-surface p-5 shadow-mu-sm dark:border-strokedark dark:bg-boxdark">
            <h2 className="text-base font-semibold text-ink dark:text-white">Cơ cấu kênh bán (4/12 cột)</h2>
            <p className="mt-2 text-sm text-ink-muted dark:text-bodydark">Website 68% · Tại quầy 21% · Tư vấn 11%</p>
          </section>
        </DashboardGridItem>

        <DashboardGridItem colSpan="half">
          <section className="rounded-card border border-ivory-line bg-surface p-5 shadow-mu-sm dark:border-strokedark dark:bg-boxdark">
            <h2 className="text-base font-semibold text-ink dark:text-white">Sản phẩm bán chạy (6/12 cột)</h2>
          </section>
        </DashboardGridItem>

        <DashboardGridItem colSpan="half">
          <section className="rounded-card border border-ivory-line bg-surface p-5 shadow-mu-sm dark:border-strokedark dark:bg-boxdark">
            <h2 className="text-base font-semibold text-ink dark:text-white">Cảnh báo tồn kho thấp (6/12 cột)</h2>
          </section>
        </DashboardGridItem>
      </>
    ),
  },
};
