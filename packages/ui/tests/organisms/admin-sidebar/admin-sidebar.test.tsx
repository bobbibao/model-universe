import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Badge } from '../../../src/atoms/badge';
import { AdminSidebar, type IAdminNavGroup } from '../../../src/organisms/admin-sidebar/admin-sidebar';

const GROUPS: readonly IAdminNavGroup[] = [
  {
    key: 'overview',
    title: 'Overview',
    items: [
      { key: 'dashboard', label: 'Dashboard', href: '/admin/dashboard', iconName: 'dashboard' },
      {
        key: 'orders',
        label: 'Orders',
        href: '/admin/orders',
        iconName: 'orders',
        badge: <Badge tone="gold">5</Badge>,
        children: [
          { key: 'order-list', label: 'Order List', href: '/admin/orders', isActive: true },
          { key: 'returns', label: 'Returns', href: '/admin/returns' },
        ],
      },
      {
        key: 'products',
        label: 'Products',
        href: '/admin/products',
        iconName: 'box',
        children: [
          { key: 'catalog', label: 'Catalog', href: '/admin/products' },
          { key: 'stock', label: 'Stock', href: '/admin/stock' },
        ],
      },
    ],
  },
];

describe('AdminSidebar', () => {
  it('renders groups, auto-expands active submenu, toggles collapsed submenus, and maintains 44px targets', async () => {
    const user = userEvent.setup();

    render(
      <AdminSidebar
        brand={<span>Model Universe</span>}
        brandCaption="Operations"
        groups={GROUPS}
        footerSlot={<a href="/">Storefront</a>}
      />,
    );

    const nav = screen.getByRole('navigation', { name: 'Menu quản trị' });
    expect(within(nav).getByText('Overview')).toBeInTheDocument();

    const ordersToggle = within(nav).getByRole('button', { name: /Orders/ });
    expect(ordersToggle).toHaveAttribute('aria-expanded', 'true');
    expect(ordersToggle).toHaveClass('min-h-11');
    expect(within(ordersToggle).getByText('5')).toBeInTheDocument();

    const activeOrderLink = within(nav).getByRole('link', { name: 'Order List' });
    expect(activeOrderLink).toHaveAttribute('aria-current', 'page');
    expect(activeOrderLink).toHaveClass('min-h-11');

    const productsToggle = within(nav).getByRole('button', { name: 'Products' });
    expect(productsToggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('link', { name: 'Catalog' })).not.toBeInTheDocument();

    await user.click(productsToggle);
    expect(productsToggle).toHaveAttribute('aria-expanded', 'true');
    expect(within(nav).getByRole('link', { name: 'Catalog' })).toHaveAttribute('href', '/admin/products');

    await user.click(ordersToggle);
    expect(ordersToggle).toHaveAttribute('aria-expanded', 'false');

    expect(screen.getByRole('link', { name: 'Storefront' })).toBeInTheDocument();
  });

  it('closes mobile slide-over on close button, backdrop click, Escape key, and link click', async () => {
    const user = userEvent.setup();
    const handleOpenChange = vi.fn();

    const { container } = render(
      <AdminSidebar
        brand={<span>MU</span>}
        groups={GROUPS}
        isOpen
        onOpenChange={handleOpenChange}
        closeLabel="Đóng menu"
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Đóng menu' }));
    expect(handleOpenChange).toHaveBeenCalledWith(false);

    handleOpenChange.mockClear();
    const backdrop = container.querySelector('[data-slot="admin-sidebar-backdrop"]');
    expect(backdrop).not.toBeNull();
    await user.click(backdrop!);
    expect(handleOpenChange).toHaveBeenCalledWith(false);

    handleOpenChange.mockClear();
    await user.keyboard('{Escape}');
    expect(handleOpenChange).toHaveBeenCalledWith(false);

    handleOpenChange.mockClear();
    await user.click(screen.getByRole('link', { name: 'Dashboard' }));
    expect(handleOpenChange).toHaveBeenCalledWith(false);
  });

  it('uses custom renderLink when provided', () => {
    render(
      <AdminSidebar
        groups={GROUPS}
        renderLink={({ href, className, children, ariaCurrent }) => (
          <a href={href} data-router="custom" className={className} aria-current={ariaCurrent}>
            {children}
          </a>
        )}
      />,
    );

    const dashboardLink = screen.getByRole('link', { name: 'Dashboard' });
    expect(dashboardLink).toHaveAttribute('data-router', 'custom');
    expect(dashboardLink).toHaveAttribute('href', '/admin/dashboard');
  });

  it('narrows to a rail of icons whose lists and search widen it again', async () => {
    const user = userEvent.setup();
    const handleCollapsedChange = vi.fn();
    const props = { groups: GROUPS, searchPlaceholder: 'Find a page', onCollapsedChange: handleCollapsedChange };
    const { rerender } = render(<AdminSidebar {...props} />);

    const narrow = screen.getByRole('button', { name: 'Thu gọn menu' });
    expect(narrow).toHaveAttribute('aria-expanded', 'true');
    await user.click(narrow);
    expect(handleCollapsedChange).toHaveBeenLastCalledWith(true);

    rerender(<AdminSidebar {...props} isCollapsed />);
    expect(screen.getByRole('button', { name: 'Mở rộng menu' })).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByRole('link', { name: 'Dashboard' })).toHaveAttribute('title', 'Dashboard');
    expect(screen.queryByRole('link', { name: 'Order List' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Products' }));
    expect(handleCollapsedChange).toHaveBeenLastCalledWith(false);
    await user.click(screen.getByRole('button', { name: 'Find a page' }));
    rerender(<AdminSidebar {...props} />);
    expect(screen.getByRole('link', { name: 'Catalog' })).toBeInTheDocument();
    expect(screen.getByRole('searchbox', { name: 'Find a page' })).toHaveFocus();
  });
});
