import type { Meta, StoryObj } from '@storybook/react-vite';
import { Badge } from '../../atoms/badge';
import { Button } from '../../atoms/button';
import { Icon } from '../../atoms/icon';
import { StoreLayout } from './store-layout';

const meta = {
  title: 'Templates/StoreLayout',
  component: StoreLayout,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
  },
} satisfies Meta<typeof StoreLayout>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: {
    skipToContentLabel: 'Chuyển tới nội dung chính',
    announcementBar: (
      <div className="bg-navy-950 px-4 py-2 text-center text-xs font-medium text-ivory">
        Miễn phí vận chuyển toàn quốc cho đơn mô hình từ 1.500.000 ₫
      </div>
    ),
    header: (
      <header className="border-b border-ivory-line bg-surface">
        <div className="mu-wrap flex h-16 items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="font-wordmark text-lg font-semibold tracking-tight text-navy-950">Model Universe</span>
            <Badge tone="brand" size="sm">
              Chính hãng
            </Badge>
          </div>
          <nav
            aria-label="Danh mục chính"
            className="hidden items-center gap-6 text-sm font-medium text-ink-muted md:flex"
          >
            <a href="#gundam" className="hover:text-brand">
              Gundam
            </a>
            <a href="#resin" className="hover:text-brand">
              Resin &amp; Statue
            </a>
            <a href="#preorder" className="hover:text-brand">
              Đặt trước
            </a>
          </nav>
          <Button variant="primary" size="sm" leadingIcon={<Icon name="bag" size={16} />}>
            Giỏ hàng (2)
          </Button>
        </div>
      </header>
    ),
    children: (
      <div className="mu-wrap space-y-6 py-10">
        <section className="rounded-panel border border-ivory-line bg-navy-950 p-8 text-ivory shadow-mu-md">
          <p className="text-xs font-medium tracking-wider text-gold uppercase">Bộ sưu tập tháng 12</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight">Mô hình sưu tầm chính hãng</h1>
          <p className="mt-2 max-w-xl text-sm text-navy-300">
            Kiểm định kỹ từng hộp trước khi xuất kho. Đóng gói chống sốc hai lớp và hỗ trợ thanh toán linh hoạt.
          </p>
        </section>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          {['MGEX Strike Freedom', 'RG Hi-Nu Gundam', 'PG Unleashed RX-78-2'].map((name) => (
            <article key={name} className="rounded-card border border-ivory-line bg-surface p-5 shadow-mu-sm">
              <h2 className="font-semibold text-ink">{name}</h2>
              <p className="mt-1 text-sm text-ink-muted">Hàng sẵn tại kho TP. HCM</p>
            </article>
          ))}
        </div>
      </div>
    ),
    footer: (
      <footer className="border-t border-ivory-line bg-navy-950 py-8 text-sm text-navy-300">
        <div className="mu-wrap flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <p className="font-medium text-ivory">Model Universe — Mô hình sưu tầm</p>
          <p>Hotline hỗ trợ: 1900 1234 · 09:00 – 21:00 hằng ngày</p>
        </div>
      </footer>
    ),
    mobileNav: (
      <nav aria-label="Thanh điều hướng di động" className="grid grid-cols-4 py-2 text-center text-xs font-medium">
        <a href="#home" className="flex flex-col items-center gap-1 py-1 text-brand">
          <Icon name="home" size={18} />
          <span>Trang chủ</span>
        </a>
        <a href="#catalog" className="flex flex-col items-center gap-1 py-1 text-ink-muted">
          <Icon name="box" size={18} />
          <span>Sản phẩm</span>
        </a>
        <a href="#cart" className="flex flex-col items-center gap-1 py-1 text-ink-muted">
          <Icon name="bag" size={18} />
          <span>Giỏ hàng</span>
        </a>
        <a href="#account" className="flex flex-col items-center gap-1 py-1 text-ink-muted">
          <Icon name="user" size={18} />
          <span>Tài khoản</span>
        </a>
      </nav>
    ),
    floatingSlot: (
      <div className="fixed right-4 bottom-24 z-30 lg:bottom-6">
        <Button variant="navy" size="md" leadingIcon={<Icon name="chat" size={16} />}>
          Hỗ trợ
        </Button>
      </div>
    ),
  },
};

export const Minimal: Story = {
  args: {
    header: (
      <header className="border-b border-ivory-line bg-surface">
        <div className="mu-wrap flex h-16 items-center justify-between">
          <span className="font-wordmark text-lg font-semibold text-navy-950">Model Universe</span>
          <span className="text-sm text-ink-muted">Thanh toán an toàn</span>
        </div>
      </header>
    ),
    children: (
      <div className="mu-wrap py-12">
        <div className="rounded-card border border-ivory-line bg-surface p-8 shadow-mu-sm">
          <h1 className="text-xl font-semibold text-ink">Nội dung trang gọn nhẹ</h1>
          <p className="mt-2 text-sm text-ink-muted">
            Phù hợp cho trang xác thực, cảm ơn đơn hàng hoặc luồng thanh toán tối giản.
          </p>
        </div>
      </div>
    ),
  },
};
