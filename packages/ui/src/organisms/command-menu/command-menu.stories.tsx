import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { CommandMenu, type ICommandMenuItem } from './command-menu';

const SAMPLE_ITEMS: readonly ICommandMenuItem[] = [
  {
    key: 'dashboard',
    label: 'Bảng điều khiển',
    group: 'Tổng quan',
    href: '/admin/dashboard',
    iconName: 'dashboard',
    description: 'Doanh thu và đơn hàng trong ngày',
  },
  {
    key: 'finance',
    label: 'Tài chính',
    group: 'Tổng quan',
    href: '/admin/finance',
    iconName: 'receipt',
    keywords: ['doanh thu', 'cong no'],
  },
  {
    key: 'orders',
    label: 'Đơn hàng',
    group: 'Vận hành',
    href: '/admin/orders',
    iconName: 'orders',
    description: 'Xác nhận, giao hàng và đối soát COD',
  },
  {
    key: 'products',
    label: 'Danh mục sản phẩm',
    group: 'Vận hành',
    href: '/admin/products',
    iconName: 'box',
    keywords: ['gunpla', 'mo hinh', 'sku'],
  },
  {
    key: 'reservations',
    label: 'Giữ hàng tại quầy',
    group: 'Vận hành',
    href: '/admin/reservations',
    iconName: 'calendar',
  },
  {
    key: 'campaigns',
    label: 'Chiến dịch ưu đãi',
    group: 'Tiếp thị',
    href: '/admin/marketing',
    iconName: 'megaphone',
  },
];

const meta = {
  title: 'Organisms/CommandMenu',
  component: CommandMenu,
  tags: ['autodocs'],
  args: {
    items: SAMPLE_ITEMS,
    triggerLabel: 'Tìm nhanh trang quản trị',
    shortcutLabel: '⌘ / Ctrl K',
    labels: {
      dialogTitle: 'Tìm nhanh trang quản trị',
      searchPlaceholder: 'Gõ "don hang", "uu dai" hoặc tên trang...',
      emptyMessage: 'Không tìm thấy trang phù hợp.',
      closeLabel: 'Đóng hộp tìm kiếm',
      formatResultCount: (count) => `${count} trang phù hợp`,
    },
  },
} satisfies Meta<typeof CommandMenu>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: (args) => {
    const [lastSelected, setLastSelected] = useState<string>('Chưa chọn');
    return (
      <div className="flex flex-col items-start gap-4 p-4">
        <CommandMenu
          {...args}
          onSelectItem={(item) => {
            setLastSelected(`${item.label} (${item.href ?? item.key})`);
          }}
        />
        <p className="text-sm text-muted">
          Mục vừa chọn: <strong className="text-ink">{lastSelected}</strong>
        </p>
      </div>
    );
  },
};

export const InitiallyOpen: Story = {
  args: {
    defaultIsOpen: true,
  },
};
