import type { Meta, StoryObj } from '@storybook/react-vite';
import { Button } from '../../atoms/button';
import { StatCard, computePercentChange } from './stat-card';

const meta = {
  title: 'Molecules/StatCard',
  component: StatCard,
  tags: ['autodocs'],
  args: {
    label: 'Doanh thu thuần',
    amountVnd: 48500000,
    locale: 'vi',
    isCompactMoney: false,
    changePercent: computePercentChange(48500000, 42000000),
    comparisonLabel: 'so với kỳ trước',
    iconName: 'trend',
    tone: 'default',
    isLoading: false,
  },
  argTypes: {
    tone: {
      control: 'select',
      options: ['default', 'lead', 'brand', 'navy', 'warning', 'danger'],
    },
    locale: {
      control: 'inline-radio',
      options: ['vi', 'en'],
    },
  },
} satisfies Meta<typeof StatCard>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const LeadQuoteCard: Story = {
  args: {
    label: 'Doanh thu thuần',
    amountVnd: 128400000,
    isCompactMoney: true,
    changePercent: 18.4,
    comparisonLabel: 'so với kỳ trước',
    detail: '96 đơn đã giao · 142 sản phẩm',
    iconName: 'chart',
    tone: 'lead',
  },
};

export const LoadingState: Story = {
  args: {
    label: 'Tiền thu ròng',
    isLoading: true,
    iconName: 'receipt',
  },
};

export const DashboardGrid: Story = {
  render: () => (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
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
        changePercent={-4.2}
        comparisonLabel="so với kỳ trước"
        iconName="receipt"
      />
      <StatCard
        tone="brand"
        label="Đã giao"
        value="96 đơn"
        detail="142 sản phẩm đã ra khỏi kho"
        changePercent={computePercentChange(96, 80)}
        comparisonLabel="so với kỳ trước"
        iconName="truck"
      />
      <StatCard
        tone="warning"
        label="Chờ thanh toán"
        value="12 đơn"
        emptyComparisonLabel="Chưa có số kỳ trước"
        changePercent={null}
        iconName="clock"
        action={
          <Button variant="ghost" size="sm">
            Xem
          </Button>
        }
      />
      <StatCard
        tone="danger"
        label="Đơn đã hủy"
        value="5 đơn"
        changePercent={12.5}
        isLowerBetter
        comparisonLabel="so với kỳ trước"
        iconName="alert"
      />
      <StatCard
        tone="default"
        label="Vốn tồn kho"
        amountVnd={542000000}
        isCompactMoney
        comparisonLabel="Hiện tại"
        iconName="box"
      />
    </div>
  ),
};
