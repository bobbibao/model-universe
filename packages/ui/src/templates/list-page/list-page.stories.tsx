import type { Meta, StoryObj } from '@storybook/react-vite';
import { Badge } from '../../atoms/badge';
import { Button } from '../../atoms/button';
import { Icon } from '../../atoms/icon';
import { Money } from '../../atoms/money';
import { Breadcrumb } from '../../molecules/breadcrumb';
import { Pagination } from '../../molecules/pagination';
import { SearchBox } from '../../molecules/search-box';
import { StatCard } from '../../molecules/stat-card';
import { StatusBadge } from '../../molecules/status-badge';
import { Tabs } from '../../molecules/tabs';
import { ListPage } from './list-page';

const meta = {
  title: 'Templates/ListPage',
  component: ListPage,
  tags: ['autodocs'],
} satisfies Meta<typeof ListPage>;

export default meta;
type Story = StoryObj<typeof meta>;

export const OrdersWorkspace: Story = {
  args: {
    breadcrumb: <Breadcrumb items={[{ label: 'Quản trị', href: '#admin' }, { label: 'Đơn hàng' }]} />,
    title: 'Đơn hàng',
    countBadge: <Badge tone="neutral">142</Badge>,
    subtitle: 'Quản lý xác nhận đơn, thanh toán trả trước và vận đơn giao hàng.',
    actions: (
      <>
        <Button variant="secondary" size="sm">
          Xuất CSV
        </Button>
        <Button variant="primary" size="sm" leadingIcon={<Icon name="plus" size={16} />}>
          Tạo đơn mới
        </Button>
      </>
    ),
    stats: (
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Chờ xác nhận" value="8 đơn" tone="warning" iconName="shield" />
        <StatCard label="Chờ xử lý" value="15 đơn" iconName="orders" />
        <StatCard label="Đang giao" value="23 đơn" iconName="truck" />
        <StatCard label="Tiền còn phải thu" amountVnd={24600000} tone="brand" iconName="bag" />
      </div>
    ),
    tabs: (
      <Tabs
        defaultValue="all"
        items={[
          { value: 'all', label: 'Tất cả', badge: '142' },
          { value: 'processing', label: 'Chờ xử lý', badge: '15' },
          { value: 'shipped', label: 'Đang giao', badge: '23' },
          { value: 'delivered', label: 'Đã giao', badge: '98' },
        ]}
      />
    ),
    filters: (
      <>
        <div className="min-w-[240px] flex-1">
          <SearchBox placeholder="Tìm mã đơn, tên khách, số điện thoại..." aria-label="Tìm đơn hàng" />
        </div>
        <Button variant="secondary" size="sm" leadingIcon={<Icon name="filter" size={16} />}>
          Kênh bán
        </Button>
      </>
    ),
    children: (
      <div className="overflow-x-auto rounded-card border border-ivory-line bg-surface shadow-mu-sm dark:border-strokedark dark:bg-boxdark">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-ivory-line bg-fill/50 text-xs text-ink-muted dark:border-strokedark dark:bg-navy-900">
            <tr>
              <th className="px-4 py-3 font-medium">Mã đơn</th>
              <th className="px-4 py-3 font-medium">Khách hàng</th>
              <th className="px-4 py-3 font-medium">Trạng thái</th>
              <th className="px-4 py-3 text-right font-medium">Giá trị</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-ivory-line dark:divide-strokedark">
            <tr>
              <td className="px-4 py-3 font-medium">#10842</td>
              <td className="px-4 py-3">Nguyễn Hoàng Nam</td>
              <td className="px-4 py-3">
                <StatusBadge status="processing" label="Chờ xử lý" />
              </td>
              <td className="px-4 py-3 text-right">
                <Money amountVnd={3650000} />
              </td>
            </tr>
            <tr>
              <td className="px-4 py-3 font-medium">#10841</td>
              <td className="px-4 py-3">Trần Thảo Vy</td>
              <td className="px-4 py-3">
                <StatusBadge status="shipped" label="Đang giao" />
              </td>
              <td className="px-4 py-3 text-right">
                <Money amountVnd={1480000} />
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    ),
    pagination: (
      <Pagination
        page={1}
        totalPages={8}
        summary="Hiển thị 1–20 trên tổng 142 đơn hàng"
        onPageChange={() => undefined}
      />
    ),
  },
};
