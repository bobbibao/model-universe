import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { Badge } from '../../atoms/badge';
import { Button } from '../../atoms/button';
import { Icon } from '../../atoms/icon';
import { AdminSidebar, type IAdminNavGroup } from './admin-sidebar';

const SAMPLE_GROUPS: readonly IAdminNavGroup[] = [
  {
    key: 'overview',
    title: 'Tổng quan',
    items: [
      { key: 'dashboard', label: 'Bảng điều khiển', href: '/admin/dashboard', iconName: 'dashboard' },
      { key: 'analytics', label: 'Phân tích', href: '/admin/analytics', iconName: 'trend' },
      { key: 'finance', label: 'Tài chính', href: '/admin/finance', iconName: 'receipt' },
    ],
  },
  {
    key: 'operations',
    title: 'Vận hành',
    items: [
      {
        key: 'products',
        label: 'Sản phẩm',
        href: '/admin/products',
        iconName: 'box',
        children: [
          { key: 'catalog', label: 'Danh mục sản phẩm', href: '/admin/products', isActive: true },
          { key: 'stock', label: 'Tồn kho', href: '/admin/stock' },
          { key: 'coupons', label: 'Mã giảm giá', href: '/admin/coupons' },
        ],
      },
      {
        key: 'orders',
        label: 'Đơn hàng',
        href: '/admin/orders',
        iconName: 'orders',
        badge: (
          <Badge tone="gold" appearance="solid" size="sm">
            12
          </Badge>
        ),
        children: [
          { key: 'order-list', label: 'Danh sách đơn', href: '/admin/orders' },
          { key: 'returns', label: 'Đổi trả & hỗ trợ', href: '/admin/returns' },
        ],
      },
      { key: 'reservations', label: 'Giữ hàng', href: '/admin/reservations', iconName: 'calendar' },
      { key: 'shipping', label: 'Vận chuyển', href: '/admin/shipping', iconName: 'truck' },
    ],
  },
  {
    key: 'marketing',
    title: 'Tiếp thị',
    items: [
      { key: 'campaigns', label: 'Chiến dịch', href: '/admin/marketing', iconName: 'megaphone' },
      { key: 'recommendations', label: 'Gợi ý sản phẩm', href: '/admin/recommendations', iconName: 'spark' },
    ],
  },
];

const meta = {
  title: 'Organisms/AdminSidebar',
  component: AdminSidebar,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
  },
  args: {
    brand: (
      <span className="inline-flex items-center gap-2 font-wordmark text-lg font-semibold text-white">
        <Icon name="spark" size={18} className="text-gold" />
        Model Universe
      </span>
    ),
    brandCaption: 'Admin Workspace',
    groups: SAMPLE_GROUPS,
    navigationLabel: 'Điều hướng quản trị',
    closeLabel: 'Đóng thanh bên',
    footerSlot: (
      <a
        href="/"
        className="flex min-h-11 items-center justify-between rounded-control px-3 text-sm font-medium text-navy-300 transition-colors hover:bg-navy-900/60 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-glow"
      >
        <span className="inline-flex items-center gap-2.5">
          <Icon name="box" size={18} />
          <span>Về cửa hàng</span>
        </span>
        <Icon name="arrow" size={16} />
      </a>
    ),
  },
} satisfies Meta<typeof AdminSidebar>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: (args) => (
    <div className="flex min-h-[640px] bg-paper">
      <AdminSidebar {...args} />
      <main className="flex-1 p-6">
        <h1 className="text-title-sm font-semibold text-ink">Danh mục sản phẩm</h1>
        <p className="mt-2 text-sm text-muted">
          Thanh điều hướng tối màu giữ cố định trên desktop và trượt vào trên màn hình nhỏ.
        </p>
      </main>
    </div>
  ),
};

export const MobileSlideOver: Story = {
  render: (args) => {
    const [isOpen, setIsOpen] = useState(true);
    return (
      <div className="min-h-[640px] bg-paper p-4">
        <Button
          variant="navy"
          onClick={() => {
            setIsOpen(true);
          }}
        >
          Mở thanh bên
        </Button>
        <AdminSidebar {...args} isOpen={isOpen} onOpenChange={setIsOpen} />
      </div>
    );
  },
};
