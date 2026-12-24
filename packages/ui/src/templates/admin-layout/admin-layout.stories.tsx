import type { Meta, StoryObj } from '@storybook/react-vite';
import { Avatar } from '../../atoms/avatar';
import { Badge } from '../../atoms/badge';
import { Icon } from '../../atoms/icon';
import { IconButton } from '../../atoms/icon-button';
import { SearchBox } from '../../molecules/search-box';
import { StatCard } from '../../molecules/stat-card';
import { AdminLayout } from './admin-layout';

const meta = {
  title: 'Templates/AdminLayout',
  component: AdminLayout,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
  },
} satisfies Meta<typeof AdminLayout>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: {
    skipToContentLabel: 'Chuyển tới nội dung chính',
    openSidebarLabel: 'Mở điều hướng',
    onOpenSidebar: () => undefined,
    sidebar: (
      <div className="flex h-full flex-col">
        <div className="border-b border-navy-800 px-5 py-5">
          <span className="font-wordmark text-base font-semibold text-white">Model Universe</span>
          <p className="mt-1 text-xs text-navy-300">Bảng vận hành cửa hàng</p>
        </div>
        <nav aria-label="Điều hướng chính" className="flex-1 space-y-1 p-3 text-sm">
          {[
            { icon: 'dashboard' as const, label: 'Tổng quan', isActive: true },
            { icon: 'orders' as const, label: 'Đơn hàng', isActive: false },
            { icon: 'box' as const, label: 'Sản phẩm & kho', isActive: false },
            { icon: 'users' as const, label: 'Khách hàng', isActive: false },
            { icon: 'chart' as const, label: 'Tài chính', isActive: false },
          ].map((item) => (
            <a
              key={item.label}
              href={`#${item.label}`}
              className={
                item.isActive
                  ? 'flex items-center gap-3 rounded-control bg-brand/20 px-3 py-2.5 font-medium text-brand-glow'
                  : 'flex items-center gap-3 rounded-control px-3 py-2.5 text-navy-300 hover:bg-navy-900 hover:text-white'
              }
            >
              <Icon name={item.icon} size={18} />
              <span>{item.label}</span>
            </a>
          ))}
        </nav>
      </div>
    ),
    headerStart: (
      <div className="flex items-center gap-2 text-sm">
        <span className="text-ink-muted dark:text-bodydark">Vận hành</span>
        <span className="text-muted">/</span>
        <strong className="font-semibold text-ink dark:text-white">Tổng quan</strong>
      </div>
    ),
    headerCenter: (
      <div className="w-full max-w-md">
        <SearchBox placeholder="Tìm đơn hàng, SKU, khách hàng..." aria-label="Tìm nhanh trong quản trị" />
      </div>
    ),
    headerEnd: (
      <>
        <IconButton aria-label="Thông báo" variant="ghost">
          <Icon name="bell" size={18} />
        </IconButton>
        <Badge tone="brand" size="sm">
          Quản trị
        </Badge>
        <Avatar name="Minh Anh" size="sm" />
      </>
    ),
    children: (
      <div className="space-y-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard tone="lead" label="Doanh thu hôm nay" amountVnd={18450000} changePercent={12.4} iconName="trend" />
          <StatCard label="Đơn chờ xác nhận" value="9 đơn" tone="warning" iconName="shield" />
          <StatCard label="Đang giao hàng" value="24 đơn" iconName="truck" />
          <StatCard label="Tồn kho sẵn bán" value="318 SKU" iconName="box" />
        </div>
        <section className="rounded-card border border-ivory-line bg-surface p-6 shadow-mu-sm dark:border-strokedark dark:bg-boxdark">
          <h2 className="text-base font-semibold text-ink dark:text-white">Hoạt động gần đây</h2>
          <p className="mt-2 text-sm text-ink-muted dark:text-bodydark">
            Khu vực nội dung chính cuộn độc lập trong khi thanh điều hướng bên trái và thanh công cụ trên cùng luôn cố
            định.
          </p>
        </section>
      </div>
    ),
  },
};
