import type { Meta, StoryObj } from '@storybook/react-vite';
import { Button } from '../../atoms/button';
import { Icon } from '../../atoms/icon';
import { Money } from '../../atoms/money';
import { Breadcrumb } from '../../molecules/breadcrumb';
import { StatusBadge } from '../../molecules/status-badge';
import { DetailPage } from './detail-page';

const meta = {
  title: 'Templates/DetailPage',
  component: DetailPage,
  tags: ['autodocs'],
} satisfies Meta<typeof DetailPage>;

export default meta;
type Story = StoryObj<typeof meta>;

export const OrderDetailView: Story = {
  args: {
    backAction: (
      <Button variant="ghost" size="sm" leadingIcon={<Icon name="chevron-left" size={16} />}>
        Danh sách đơn
      </Button>
    ),
    breadcrumb: (
      <Breadcrumb
        items={[{ label: 'Quản trị', href: '#admin' }, { label: 'Đơn hàng', href: '#orders' }, { label: '#10842' }]}
      />
    ),
    title: 'Đơn hàng #10842',
    status: <StatusBadge status="processing" label="Chờ xử lý" size="md" />,
    subtitle: '22/12/2026 14:15 · Nguyễn Hoàng Nam · nam.nguyen@example.com',
    actions: (
      <>
        <Button variant="secondary" size="sm">
          In phiếu gửi
        </Button>
        <Button variant="primary" size="sm">
          Xác nhận đơn
        </Button>
      </>
    ),
    meta: (
      <dl className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div>
          <dt className="text-xs text-ink-muted dark:text-bodydark">Tổng giá trị đơn</dt>
          <dd className="mt-1">
            <Money amountVnd={3650000} size="lg" />
          </dd>
        </div>
        <div>
          <dt className="text-xs text-ink-muted dark:text-bodydark">Đã thanh toán trước</dt>
          <dd className="mt-1">
            <Money amountVnd={1000000} size="lg" tone="brand" />
          </dd>
        </div>
        <div>
          <dt className="text-xs text-ink-muted dark:text-bodydark">Còn lại (COD)</dt>
          <dd className="mt-1">
            <Money amountVnd={2650000} size="lg" tone="sale" />
          </dd>
        </div>
      </dl>
    ),
    asideAriaLabel: 'Xử lý đơn hàng',
    children: (
      <>
        <section className="rounded-card border border-ivory-line bg-surface p-5 shadow-mu-sm dark:border-strokedark dark:bg-boxdark">
          <h2 className="text-base font-semibold text-ink dark:text-white">Sản phẩm trong đơn</h2>
          <div className="mt-4 flex items-center justify-between gap-4 border-t border-ivory-line pt-4 text-sm dark:border-strokedark">
            <div>
              <p className="font-medium text-ink dark:text-white">MGEX 1/100 Strike Freedom Gundam</p>
              <p className="text-xs text-ink-muted dark:text-bodydark">SKU: BDI-MGEX-SF · SL: 1</p>
            </div>
            <Money amountVnd={3650000} />
          </div>
        </section>

        <section className="rounded-card border border-ivory-line bg-surface p-5 shadow-mu-sm dark:border-strokedark dark:bg-boxdark">
          <h2 className="text-base font-semibold text-ink dark:text-white">Thông tin giao nhận</h2>
          <p className="mt-2 text-sm text-ink-muted dark:text-bodydark">
            Nguyễn Hoàng Nam · 0901 234 567 · 128 Nguyễn Thị Minh Khai, Quận 3, TP. Hồ Chí Minh
          </p>
        </section>
      </>
    ),
    aside: (
      <section className="space-y-4 rounded-card border border-ivory-line bg-surface p-5 shadow-mu-sm dark:border-strokedark dark:bg-boxdark">
        <h2 className="text-base font-semibold text-ink dark:text-white">Xử lý đơn</h2>
        <p className="text-sm text-ink-muted dark:text-bodydark">
          Khách đã chuyển khoản đặt cọc 1.000.000 ₫. Kiểm tra tình trạng hộp trước khi tạo vận đơn.
        </p>
        <div className="flex flex-col gap-2">
          <Button variant="primary" isFullWidth>
            Xác nhận và tạo vận đơn
          </Button>
          <Button variant="secondary" isFullWidth>
            Hủy đơn hàng
          </Button>
        </div>
      </section>
    ),
  },
};
