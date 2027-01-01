import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ListPage } from '../../../src/templates/list-page/list-page';

describe('ListPage', () => {
  it('renders header, stats, tabs, filters, main content, pagination, and footer slots', () => {
    render(
      <ListPage
        breadcrumb={<nav aria-label="Breadcrumb">Quản trị / Đơn hàng</nav>}
        title="Đơn hàng"
        countBadge={<span>142 đơn</span>}
        subtitle="Theo dõi xử lý, thanh toán và vận đơn"
        actions={<button type="button">Tạo đơn mới</button>}
        stats={<div>KPI strip</div>}
        banner={<div role="alert">Có 3 đơn cần xác nhận</div>}
        tabs={<div role="tablist">Tất cả · Chờ xử lý</div>}
        filters={<input type="search" aria-label="Tìm đơn hàng" />}
        pagination={<nav aria-label="Phân trang">Trang 1 / 8</nav>}
        footer={<div>Cập nhật lúc 14:30</div>}
      >
        <div role="table">Bảng dữ liệu đơn hàng</div>
      </ListPage>,
    );

    expect(screen.getByRole('heading', { level: 1, name: 'Đơn hàng' })).toBeInTheDocument();
    expect(screen.getByText('142 đơn')).toBeInTheDocument();
    expect(screen.getByText('Theo dõi xử lý, thanh toán và vận đơn')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Tạo đơn mới' })).toBeInTheDocument();
    expect(screen.getByText('KPI strip')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Có 3 đơn cần xác nhận');
    expect(screen.getByRole('tablist')).toBeInTheDocument();
    expect(screen.getByRole('searchbox', { name: 'Tìm đơn hàng' })).toBeInTheDocument();
    expect(screen.getByRole('table')).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Phân trang' })).toBeInTheDocument();
    expect(screen.getByText('Cập nhật lúc 14:30')).toBeInTheDocument();
  });

  it('omits optional sections when only title and children are passed', () => {
    const { container } = render(
      <ListPage title="Danh mục">
        <div>Nội dung danh sách</div>
      </ListPage>,
    );

    expect(screen.getByRole('heading', { level: 1, name: 'Danh mục' })).toBeInTheDocument();
    expect(container.querySelector('[data-slot="list-page-breadcrumb"]')).toBeNull();
    expect(container.querySelector('[data-slot="list-page-actions"]')).toBeNull();
    expect(container.querySelector('[data-slot="list-page-stats"]')).toBeNull();
    expect(container.querySelector('[data-slot="list-page-tabs"]')).toBeNull();
    expect(container.querySelector('[data-slot="list-page-filters"]')).toBeNull();
    expect(container.querySelector('[data-slot="list-page-pagination"]')).toBeNull();
    expect(container.querySelector('[data-slot="list-page-footer"]')).toBeNull();
  });
});
