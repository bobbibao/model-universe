import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { AdminLayout } from '../../../src/templates/admin-layout/admin-layout';

describe('AdminLayout', () => {
  it('keeps the shared scroll container available when a hidden list remains beside a detail page', () => {
    render(
      <AdminLayout skipToContentLabel="Nội dung" openSidebarLabel="Mở menu">
        <section hidden data-fitted="" />
        <article>Chi tiết</article>
      </AdminLayout>,
    );
    const main = screen.getByRole('main');
    expect(main).toHaveClass('md:overflow-y-auto');
    expect(main.className).not.toContain('overflow-hidden');
  });

  it('renders skip link, sidebar rail, sticky header slots, and main workspace', async () => {
    const user = userEvent.setup();
    const handleOpenSidebar = vi.fn();

    const { container } = render(
      <AdminLayout
        skipToContentLabel="Đi tới nội dung quản trị"
        openSidebarLabel="Mở menu điều hướng"
        onOpenSidebar={handleOpenSidebar}
        isSidebarOpen={false}
        sidebar={<nav aria-label="Điều hướng quản trị">Tổng quan</nav>}
        headerStart={<span>Quản trị / Đơn hàng</span>}
        headerCenter={<input type="search" aria-label="Tìm nhanh" />}
        headerEnd={<button type="button">Hồ sơ</button>}
        floatingSlot={<div>Trợ lý vận hành</div>}
      >
        <h1>Danh sách đơn hàng</h1>
      </AdminLayout>,
    );

    const skipLink = screen.getByRole('link', { name: 'Đi tới nội dung quản trị' });
    expect(skipLink).toHaveAttribute('href', '#admin-main-content');

    const main = screen.getByRole('main');
    expect(main).toHaveAttribute('id', 'admin-main-content');
    expect(screen.getByRole('heading', { name: 'Danh sách đơn hàng' })).toBeInTheDocument();

    const sidebarAside = container.querySelector('[data-slot="admin-sidebar"]');
    expect(sidebarAside).toHaveClass('lg:w-60', 'lg:shrink-0');

    const menuButton = screen.getByRole('button', { name: 'Mở menu điều hướng' });
    expect(menuButton).toHaveAttribute('aria-expanded', 'false');
    expect(menuButton).toHaveClass('min-h-11', 'min-w-11');
    await user.click(menuButton);
    expect(handleOpenSidebar).toHaveBeenCalledTimes(1);

    expect(screen.getByText('Quản trị / Đơn hàng')).toBeInTheDocument();
    expect(screen.getByRole('searchbox', { name: 'Tìm nhanh' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Hồ sơ' })).toBeInTheDocument();
    expect(screen.getByText('Trợ lý vận hành')).toBeInTheDocument();

    const root = container.querySelector('[data-slot="admin-layout"]');
    expect(root).toHaveClass('bg-cream', 'dark:bg-boxdark-2');
    // Without this, hidden inputs of a long form make the document scroll past the layout.
    expect(screen.getByRole('main')).toHaveClass('relative', 'md:overflow-y-auto');
  });

  it('omits header and sidebar wrappers when not provided', () => {
    const { container } = render(
      <AdminLayout>
        <div>Nội dung độc lập</div>
      </AdminLayout>,
    );

    expect(container.querySelector('[data-slot="admin-sidebar"]')).toBeNull();
    expect(container.querySelector('[data-slot="admin-header"]')).toBeNull();
    expect(container.querySelector('[data-slot="admin-floating"]')).toBeNull();
    expect(screen.getByText('Nội dung độc lập')).toBeInTheDocument();
  });
});
