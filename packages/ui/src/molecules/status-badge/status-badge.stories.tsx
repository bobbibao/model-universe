import type { Meta, StoryObj } from '@storybook/react-vite';
import { STATUS_KEYS, StatusBadge, type StatusKey } from './status-badge';

const SAMPLE_LABELS: Record<StatusKey, string> = {
  processing: 'Đang xử lý',
  pending: 'Chờ xác nhận',
  awaiting_payment: 'Chờ thanh toán',
  confirmed: 'Đã xác nhận',
  shipped: 'Đã gửi hàng',
  shipping: 'Đang vận chuyển',
  delivered: 'Đã giao hàng',
  paid: 'Đã thanh toán',
  settled: 'Đã tất toán',
  underpaid: 'Thanh toán thiếu',
  cancelled: 'Đã hủy',
  returned: 'Đã hoàn trả',
  refunded: 'Đã hoàn tiền',
  active: 'Đang hoạt động',
  paused: 'Tạm dừng',
  draft: 'Bản nháp',
  info: 'Thông tin',
  warning: 'Cần chú ý',
  danger: 'Cảnh báo',
};

const meta = {
  title: 'Molecules/StatusBadge',
  component: StatusBadge,
  tags: ['autodocs'],
  args: {
    status: 'delivered',
    label: 'Đã giao hàng',
    hasDot: true,
    size: 'sm',
    appearance: 'soft',
  },
  argTypes: {
    status: {
      control: 'select',
      options: [...STATUS_KEYS],
    },
    size: {
      control: 'inline-radio',
      options: ['sm', 'md'],
    },
    appearance: {
      control: 'inline-radio',
      options: ['soft', 'solid', 'outline'],
    },
  },
} satisfies Meta<typeof StatusBadge>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const WithIcon: Story = {
  args: {
    status: 'shipping',
    label: 'Đang vận chuyển',
    iconName: 'truck',
    hasDot: false,
    size: 'md',
  },
};

export const AllStatuses: Story = {
  render: () => (
    <div className="flex flex-wrap gap-2">
      {STATUS_KEYS.map((statusKey) => (
        <StatusBadge key={statusKey} status={statusKey} label={SAMPLE_LABELS[statusKey]} />
      ))}
    </div>
  ),
};

export const LegacyUppercaseCodes: Story = {
  render: () => (
    <div className="flex flex-wrap gap-2">
      <StatusBadge status="PROCESSING" label="PROCESSING" />
      <StatusBadge status="SHIPPED" label="SHIPPED" />
      <StatusBadge status="DELIVERED" label="DELIVERED" />
      <StatusBadge status="CANCELLED" label="CANCELLED" />
      <StatusBadge status="PAID" label="PAID" />
      <StatusBadge status="PENDING" label="PENDING" />
      <StatusBadge status="DUE_GRACE" label="DUE_GRACE" />
    </div>
  ),
};
