import type { Meta, StoryObj } from '@storybook/react-vite';
import { Badge } from '../../atoms/badge';
import { Button } from '../../atoms/button';
import { Icon } from '../../atoms/icon';
import { SiteFooter } from './site-footer';

const SAMPLE_COLUMNS = [
  {
    key: 'shop',
    title: 'Cửa hàng',
    links: [
      { key: 'catalog', label: 'Tất cả mô hình', href: '/cua-hang' },
      { key: 'offers', label: 'Ưu đãi', href: '/uu-dai' },
      { key: 'guides', label: 'Hướng dẫn lắp ráp', href: '/huong-dan' },
      { key: 'wishlist', label: 'Danh sách yêu thích', href: '/wishlist' },
    ],
  },
  {
    key: 'services',
    title: 'Dịch vụ',
    links: [
      { key: 'holds', label: 'Giữ hàng tại quầy', href: '/reservations' },
      { key: 'buyback', label: 'Thu mua mô hình', href: '/services/sell' },
      { key: 'trade', label: 'Đổi cũ lấy mới', href: '/services/trade' },
      { key: 'loyalty', label: 'Thành viên', href: '/services/loyalty' },
    ],
  },
  {
    key: 'support',
    title: 'Hỗ trợ',
    links: [
      { key: 'orders', label: 'Tra cứu đơn hàng', href: '/order-history' },
      { key: 'contact', label: 'Liên hệ', href: '/contact' },
      { key: 'about', label: 'Về chúng tôi', href: '/about' },
    ],
  },
] as const;

const meta = {
  title: 'Organisms/SiteFooter',
  component: SiteFooter,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
  },
  args: {
    brand: (
      <span className="inline-flex items-center gap-2 font-wordmark text-xl font-semibold tracking-tight text-white">
        <Icon name="spark" size={20} className="text-gold" />
        Model Universe
      </span>
    ),
    tagline: 'Không gian sưu tầm mô hình chính hãng dành cho người chơi tại Việt Nam.',
    columns: SAMPLE_COLUMNS,
    contactItems: [
      {
        key: 'phone',
        label: 'Hotline',
        value: '0900 000 000',
        href: 'tel:+84900000000',
        iconName: 'phone',
      },
      {
        key: 'email',
        label: 'Email hỗ trợ',
        value: 'support@example.com',
        href: 'mailto:support@example.com',
        iconName: 'mail',
      },
      {
        key: 'hours',
        label: 'Giờ mở cửa',
        value: '09:00 – 21:00 mỗi ngày',
        iconName: 'clock',
      },
    ],
    socialLinks: [
      { key: 'chat', label: 'Chat', href: 'https://example.com/chat', icon: <Icon name="chat" size={18} /> },
      {
        key: 'share',
        label: 'Community',
        href: 'https://example.com/community',
        icon: <Icon name="share" size={18} />,
      },
    ],
    copyright: '© 2026 Model Universe. All rights reserved.',
    legalLinks: [
      { key: 'privacy', label: 'Chính sách bảo mật', href: '/privacy' },
      { key: 'terms', label: 'Điều khoản sử dụng', href: '/terms' },
    ],
  },
} satisfies Meta<typeof SiteFooter>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: {
    bottomStartSlot: (
      <div className="flex items-center gap-2">
        <Badge tone="navy" appearance="outline" className="border-white/20 text-cream">
          Chuyển khoản
        </Badge>
        <Badge tone="navy" appearance="outline" className="border-white/20 text-cream">
          COD
        </Badge>
      </div>
    ),
  },
};

export const WithAsideSlot: Story = {
  args: {
    asideSlot: (
      <div className="rounded-card border border-white/10 bg-navy-900/60 p-5">
        <h2 className="text-sm font-semibold text-white">Nhận tin hàng mới về</h2>
        <p className="mt-2 text-xs leading-relaxed text-navy-300">
          Cập nhật lịch restock Gunpla và chương trình ưu đãi hàng tuần.
        </p>
        <div className="mt-4">
          <Button variant="primary" size="sm" isFullWidth className="focus-visible:outline-brand-glow">
            Đăng ký nhận tin
          </Button>
        </div>
      </div>
    ),
  },
};
