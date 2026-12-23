import type { Meta, StoryObj } from '@storybook/react-vite';
import { Badge } from '../../atoms/badge';
import { Button } from '../../atoms/button';
import { Icon } from '../../atoms/icon';
import { SearchBox } from '../../molecules/search-box';
import { SiteHeader } from './site-header';

const SAMPLE_NAV_ITEMS = [
  { key: 'shop', label: 'Cửa hàng', href: '/cua-hang', isActive: true },
  {
    key: 'offers',
    label: 'Ưu đãi',
    href: '/uu-dai',
    badge: (
      <Badge tone="sale" appearance="solid" size="sm">
        Hot
      </Badge>
    ),
  },
  { key: 'services', label: 'Dịch vụ', href: '/services' },
  { key: 'guides', label: 'Hướng dẫn', href: '/huong-dan' },
] as const;

const BrandWordmark = () => (
  <a
    href="/"
    className="inline-flex min-h-11 items-center gap-2.5 rounded-control px-1 font-wordmark text-lg font-semibold tracking-tight text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-glow"
  >
    <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-gold/15 text-gold">
      <Icon name="spark" size={18} />
    </span>
    <span>Model Universe</span>
  </a>
);

const meta = {
  title: 'Organisms/SiteHeader',
  component: SiteHeader,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
  },
  args: {
    brand: <BrandWordmark />,
    navItems: SAMPLE_NAV_ITEMS,
    cartCount: 3,
    cartHref: '/cart',
    cartLabel: 'Giỏ hàng',
    navLabel: 'Điều hướng chính',
    mobileNavLabel: 'Điều hướng di động',
    menuLabel: 'Mở menu',
    closeMenuLabel: 'Đóng menu',
    mobileMenuTitle: 'Model Universe',
  },
} satisfies Meta<typeof SiteHeader>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: {
    actionsSlot: (
      <Button
        variant="ghost"
        size="sm"
        className="text-cream hover:bg-white/10 hover:text-white focus-visible:outline-brand-glow"
        leadingIcon={<Icon name="user" size={18} />}
      >
        Tài khoản
      </Button>
    ),
    mobileFooterSlot: (
      <div className="flex flex-col gap-2">
        <a
          href="/wishlist"
          className="inline-flex min-h-11 items-center gap-2.5 rounded-control px-3 text-sm font-medium text-navy-300 hover:bg-navy-900/60 hover:text-white"
        >
          <Icon name="heart" size={18} />
          <span>Đã lưu</span>
        </a>
        <a
          href="/auth/signin"
          className="inline-flex min-h-11 items-center gap-2.5 rounded-control px-3 text-sm font-medium text-navy-300 hover:bg-navy-900/60 hover:text-white"
        >
          <Icon name="user" size={18} />
          <span>Đăng nhập</span>
        </a>
      </div>
    ),
  },
};

export const WithSearchSlot: Story = {
  args: {
    searchSlot: (
      <SearchBox
        aria-label="Tìm mô hình"
        placeholder="Tìm Gundam, figure, phụ kiện..."
        inputClassName="border-white/15 bg-navy-900/80 text-white placeholder:text-navy-300 focus-visible:border-brand-glow"
      />
    ),
    cartCount: 120,
    actionsSlot: (
      <Button variant="primary" size="sm" className="focus-visible:outline-brand-glow">
        Đăng nhập
      </Button>
    ),
  },
};

export const EmptyCartButtonTrigger: Story = {
  args: {
    cartCount: 0,
    cartHref: undefined,
    onCartClick: () => undefined,
  },
};
