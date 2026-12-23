import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { DetailPage } from '../../../src/templates/detail-page/detail-page';

describe('DetailPage', () => {
  it('renders navigation, header with status/meta/actions, 2-column body with sticky aside, and footer', () => {
    const { container } = render(
      <DetailPage
        backAction={<a href="#orders">Quay lại</a>}
        breadcrumb={<nav aria-label="Breadcrumb">Đơn hàng / #10842</nav>}
        title="Đơn hàng #10842"
        subtitle="Tạo ngày 22/12/2026 · Khách hàng Nguyễn Hoàng Nam"
        status={<span>Chờ xử lý</span>}
        meta={<dl>Tổng đơn: 3.650.000 ₫</dl>}
        actions={<button type="button">Xác nhận đơn</button>}
        asideAriaLabel="Thao tác xử lý đơn"
        aside={<section>Bảng thanh toán trả trước</section>}
        footer={<div>Lịch sử thay đổi đơn hàng</div>}
      >
        <section>Danh sách sản phẩm trong đơn</section>
      </DetailPage>,
    );

    expect(screen.getByRole('link', { name: 'Quay lại' })).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Breadcrumb' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Đơn hàng #10842' })).toBeInTheDocument();
    expect(screen.getByText('Chờ xử lý')).toBeInTheDocument();
    expect(screen.getByText('Tổng đơn: 3.650.000 ₫')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Xác nhận đơn' })).toBeInTheDocument();
    expect(screen.getByText('Danh sách sản phẩm trong đơn')).toBeInTheDocument();

    const aside = screen.getByRole('complementary', { name: 'Thao tác xử lý đơn' });
    expect(aside).toHaveClass('lg:sticky');
    expect(aside).toHaveTextContent('Bảng thanh toán trả trước');
    expect(container.querySelector('[data-slot="detail-page-body"]')).toHaveClass('lg:grid-cols-[minmax(0,1fr)_360px]');
    expect(screen.getByText('Lịch sử thay đổi đơn hàng')).toBeInTheDocument();
  });

  it('collapses to a single column when aside is omitted', () => {
    const { container } = render(
      <DetailPage title="Chi tiết sản phẩm">
        <div>Thông tin chi tiết</div>
      </DetailPage>,
    );

    expect(container.querySelector('[data-slot="detail-page-nav"]')).toBeNull();
    expect(container.querySelector('[data-slot="detail-page-meta"]')).toBeNull();
    expect(container.querySelector('[data-slot="detail-page-aside"]')).toBeNull();
    expect(container.querySelector('[data-slot="detail-page-footer"]')).toBeNull();
    expect(container.querySelector('[data-slot="detail-page-body"]')).not.toHaveClass(
      'lg:grid-cols-[minmax(0,1fr)_360px]',
    );
  });
});
