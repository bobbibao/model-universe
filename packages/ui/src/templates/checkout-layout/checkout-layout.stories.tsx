import type { Meta, StoryObj } from '@storybook/react-vite';
import { Button } from '../../atoms/button';
import { Divider } from '../../atoms/divider';
import { Money } from '../../atoms/money';
import { Breadcrumb } from '../../molecules/breadcrumb';
import { CheckoutLayout } from './checkout-layout';

const meta = {
  title: 'Templates/CheckoutLayout',
  component: CheckoutLayout,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
  },
} satisfies Meta<typeof CheckoutLayout>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: {
    breadcrumb: <Breadcrumb items={[{ label: 'Trang chủ', href: '#home' }, { label: 'Giỏ hàng & thanh toán' }]} />,
    header: (
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-2xl font-semibold tracking-tight text-ink">Giỏ hàng của bạn</h1>
        <span className="text-sm text-ink-muted">2 sản phẩm sẵn sàng giao</span>
      </div>
    ),
    stepper: (
      <ol className="flex flex-wrap items-center gap-3 text-sm">
        <li className="rounded-full bg-navy-950 px-3 py-1 font-medium text-white">1. Kiểm tra giỏ hàng</li>
        <li className="rounded-full bg-fill px-3 py-1 text-ink-muted">2. Giao nhận &amp; thanh toán</li>
        <li className="rounded-full bg-fill px-3 py-1 text-ink-muted">3. Xác nhận đơn</li>
      </ol>
    ),
    summaryAriaLabel: 'Tóm tắt đơn hàng',
    children: (
      <>
        <section className="rounded-card border border-ivory-line bg-surface p-5 shadow-mu-sm">
          <h2 className="text-base font-semibold text-ink">Sản phẩm đã chọn</h2>
          <div className="mt-4 divide-y divide-ivory-line">
            <div className="flex items-center justify-between gap-4 py-3">
              <div>
                <p className="font-medium text-ink">MGEX 1/100 Strike Freedom Gundam</p>
                <p className="text-xs text-ink-muted">Mới nguyên seal · Số lượng: 1</p>
              </div>
              <Money amountVnd={3650000} tone="sale" />
            </div>
            <div className="flex items-center justify-between gap-4 py-3">
              <div>
                <p className="font-medium text-ink">Kìm cắt mô hình GodHand SPN-120</p>
                <p className="text-xs text-ink-muted">Phụ kiện · Số lượng: 1</p>
              </div>
              <Money amountVnd={1250000} />
            </div>
          </div>
        </section>

        <section className="rounded-card border border-ivory-line bg-surface p-5 shadow-mu-sm">
          <h2 className="text-base font-semibold text-ink">Hình thức nhận hàng &amp; thanh toán</h2>
          <p className="mt-2 text-sm text-ink-muted">
            Giao tận nơi toàn quốc hoặc nhận trực tiếp tại showroom Model Universe. Hỗ trợ cọc trước qua VietQR.
          </p>
        </section>
      </>
    ),
    summary: (
      <section className="rounded-card border border-ivory-line bg-surface p-5 shadow-mu-sm">
        <h2 className="text-base font-semibold text-ink">Tóm tắt đơn hàng</h2>
        <div className="mt-4 space-y-2.5 text-sm">
          <div className="flex justify-between text-ink-muted">
            <span>Tiền hàng</span>
            <Money amountVnd={4900000} />
          </div>
          <div className="flex justify-between text-brand-deep">
            <span>Ưu đãi thành viên</span>
            <span>-250.000 ₫</span>
          </div>
          <div className="flex justify-between text-ink-muted">
            <span>Phí vận chuyển</span>
            <span>Miễn phí</span>
          </div>
          <Divider />
          <div className="flex items-baseline justify-between pt-1">
            <span className="font-semibold text-ink">Tổng thanh toán</span>
            <Money amountVnd={4650000} size="lg" tone="sale" />
          </div>
        </div>
        <Button variant="primary" isFullWidth className="mt-5">
          Đặt hàng ngay
        </Button>
      </section>
    ),
    mobileSummaryBar: (
      <div className="flex items-center justify-between gap-4">
        <div>
          <p className="text-xs text-ink-muted">Tổng cộng (2 sản phẩm)</p>
          <Money amountVnd={4650000} size="lg" tone="sale" />
        </div>
        <Button variant="primary" size="md">
          Đặt hàng
        </Button>
      </div>
    ),
  },
};
