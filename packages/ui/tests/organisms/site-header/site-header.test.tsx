import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Badge } from '../../../src/atoms/badge';
import { SiteHeader } from '../../../src/organisms/site-header/site-header';

const NAV_ITEMS = [
  { key: 'shop', label: 'Cửa hàng', href: '/cua-hang', isActive: true },
  {
    key: 'offers',
    label: 'Ưu đãi',
    href: '/uu-dai',
    badge: (
      <Badge tone="sale" appearance="solid" size="sm">
        New
      </Badge>
    ),
  },
  { key: 'services', label: 'Dịch vụ', href: '/services' },
] as const;

describe('SiteHeader', () => {
  it('renders brand, primary nav with active indicator, slots, and cart count link', () => {
    render(
      <SiteHeader
        brand={<a href="/">Model Universe</a>}
        navItems={NAV_ITEMS}
        searchSlot={<input aria-label="Search store" placeholder="Search" />}
        actionsSlot={<button type="button">Sign in</button>}
        cartCount={4}
        cartHref="/cart"
        cartLabel="Giỏ hàng"
      />,
    );

    expect(screen.getByRole('banner')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Model Universe' })).toHaveAttribute('href', '/');

    const nav = screen.getByRole('navigation', { name: 'Menu chính' });
    const shopLink = within(nav).getByRole('link', { name: 'Cửa hàng' });
    expect(shopLink).toHaveAttribute('href', '/cua-hang');
    expect(shopLink).toHaveAttribute('aria-current', 'page');

    const offersLink = within(nav).getByRole('link', { name: /Ưu đãi/ });
    expect(offersLink).not.toHaveAttribute('aria-current');
    expect(within(offersLink).getByText('New')).toBeInTheDocument();

    expect(screen.getByLabelText('Search store')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeInTheDocument();

    const cartLink = screen.getByRole('link', { name: 'Giỏ hàng (4)' });
    expect(cartLink).toHaveAttribute('href', '/cart');
    expect(within(cartLink).getByText('4')).toBeInTheDocument();
  });

  it('caps cart count display at 99+ and supports onCartClick button trigger', async () => {
    const user = userEvent.setup();
    const handleCartClick = vi.fn();

    render(
      <SiteHeader
        brand={<span>MU</span>}
        navItems={NAV_ITEMS}
        cartCount={128}
        cartLabel="Cart"
        onCartClick={handleCartClick}
      />,
    );

    const cartButton = screen.getByRole('button', { name: 'Cart (128)' });
    expect(within(cartButton).getByText('99+')).toBeInTheDocument();

    await user.click(cartButton);
    expect(handleCartClick).toHaveBeenCalledTimes(1);
  });

  it('opens mobile drawer via Radix Dialog and closes when selecting a link or close button', async () => {
    const user = userEvent.setup();

    render(
      <SiteHeader
        brand={<span>MU</span>}
        navItems={NAV_ITEMS}
        menuLabel="Mở menu"
        closeMenuLabel="Đóng menu"
        mobileMenuTitle="Danh mục"
        mobileNavLabel="Điều hướng di động"
        mobileFooterSlot={<a href="/wishlist">Đã lưu</a>}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Mở menu' }));

    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('Danh mục')).toBeInTheDocument();
    expect(within(dialog).getByRole('link', { name: 'Đã lưu' })).toBeInTheDocument();

    const mobileNav = within(dialog).getByRole('navigation', { name: 'Điều hướng di động' });
    const mobileServiceLink = within(mobileNav).getByRole('link', { name: 'Dịch vụ' });
    expect(mobileServiceLink).toHaveClass('min-h-11');

    await user.click(mobileServiceLink);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Mở menu' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Đóng menu' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('uses custom renderLink for router-agnostic navigation', () => {
    render(
      <SiteHeader
        brand={<span>MU</span>}
        navItems={[{ key: 'home', label: 'Trang chủ', href: '/', isActive: true }]}
        cartHref="/cart"
        renderLink={({ href, className, children, ariaCurrent, ariaLabel }) => (
          <a
            href={href}
            data-router-link="true"
            className={className}
            aria-current={ariaCurrent}
            aria-label={ariaLabel}
          >
            {children}
          </a>
        )}
      />,
    );

    const customLinks = screen.getAllByRole('link');
    expect(customLinks).toHaveLength(2);
    for (const link of customLinks) {
      expect(link).toHaveAttribute('data-router-link', 'true');
    }
  });
});
