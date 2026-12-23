import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { CheckoutLayout } from '../../../src/templates/checkout-layout/checkout-layout';

describe('CheckoutLayout', () => {
  it('renders top zone, 2-column checkout grid with sticky summary aside, and mobile summary bar', () => {
    const { container } = render(
      <CheckoutLayout
        breadcrumb={<nav aria-label="Breadcrumb">Trang chủ / Giỏ hàng</nav>}
        header={<h1>Giỏ hàng &amp; thanh toán</h1>}
        stepper={<div>Bước 1 / 3</div>}
        banner={<div role="status">Đơn chờ thanh toán QR MUC1024</div>}
        summaryAriaLabel="Tóm tắt đơn hàng"
        summary={<div>Tổng thanh toán: 2.450.000 ₫</div>}
        mobileSummaryBar={
          <div>
            <span>2.450.000 ₫</span>
            <button type="button">Đặt hàng</button>
          </div>
        }
        footer={<div>Gợi ý mua kèm</div>}
      >
        <div>Danh sách sản phẩm và địa chỉ giao hàng</div>
      </CheckoutLayout>,
    );

    expect(screen.getByRole('heading', { name: 'Giỏ hàng & thanh toán' })).toBeInTheDocument();
    expect(screen.getByText('Bước 1 / 3')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('MUC1024');
    expect(screen.getByText('Danh sách sản phẩm và địa chỉ giao hàng')).toBeInTheDocument();

    const summaryAside = screen.getByRole('complementary', { name: 'Tóm tắt đơn hàng' });
    expect(summaryAside).toHaveClass('lg:sticky');
    expect(summaryAside).toHaveTextContent('2.450.000 ₫');

    expect(container.querySelector('[data-slot="checkout-grid"]')).toHaveClass(
      'lg:grid-cols-[minmax(0,1fr)_380px]',
      'xl:grid-cols-[minmax(0,1fr)_420px]',
    );
    expect(container.querySelector('[data-slot="checkout-mobile-bar"]')).toBeInTheDocument();
    expect(container.querySelector('[data-slot="checkout-layout"]')).toHaveClass('pb-28');
    expect(screen.getByText('Gợi ý mua kèm')).toBeInTheDocument();
  });

  it('omits optional zones and falls back to single column when summary is absent', () => {
    const { container } = render(
      <CheckoutLayout>
        <div>Giỏ hàng trống</div>
      </CheckoutLayout>,
    );

    expect(container.querySelector('[data-slot="checkout-top-zone"]')).toBeNull();
    expect(container.querySelector('[data-slot="checkout-summary"]')).toBeNull();
    expect(container.querySelector('[data-slot="checkout-mobile-bar"]')).toBeNull();
    expect(container.querySelector('[data-slot="checkout-footer"]')).toBeNull();
    expect(container.querySelector('[data-slot="checkout-grid"]')).not.toHaveClass(
      'lg:grid-cols-[minmax(0,1fr)_380px]',
    );
    expect(container.querySelector('[data-slot="checkout-layout"]')).not.toHaveClass('pb-28');
  });
});
