import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { OrderSummary, type IOrderSummaryItem } from '../../../src/organisms/order-summary/order-summary';

const fiveItems: readonly IOrderSummaryItem[] = [
  { id: '1', name: 'Model A', imageUrl: 'https://example.com/a.jpg', quantity: 2 },
  { id: '2', name: 'Model B', imageUrl: 'https://example.com/b.jpg', quantity: 1 },
  { id: '3', name: 'Model C', imageUrl: 'https://example.com/c.jpg', quantity: 1 },
  { id: '4', name: 'Model D', imageUrl: 'https://example.com/d.jpg', quantity: 1 },
  { id: '5', name: 'Model E', imageUrl: 'https://example.com/e.jpg', quantity: 1 },
];

describe('OrderSummary', () => {
  it('renders up to 4 thumbnails with +N overflow pill, courier carrier/parcels, and itemized VND ledger', () => {
    render(
      <OrderSummary
        title="Tóm tắt đơn hàng"
        items={fiveItems}
        itemCount={6}
        fulfillmentMode="courier"
        recipient="Nguyễn Văn A"
        address="123 Lê Lợi, Q.1, TP.HCM"
        carrierName="GHN Express"
        parcelCount={2}
        shippingFeeVnd={35000}
        goodsSubtotalVnd={5000000}
        discountLines={[
          { id: 'v1', label: 'Mã giảm giá SALE10', amountVnd: 500000 },
          { id: 'ship', label: 'Freeship', amountVnd: 35000 },
        ]}
        totalVnd={4500000}
        upfrontDueVnd={1000000}
        remainingBalanceVnd={3500000}
        earnedPoints={450}
        footerNote="Giữ hàng trong 15 phút."
      />,
    );

    expect(screen.getByRole('heading', { name: 'Tóm tắt đơn hàng' })).toBeInTheDocument();
    expect(screen.getAllByRole('img')).toHaveLength(4);
    expect(screen.getByText('+1')).toBeInTheDocument();
    expect(screen.getByText('×2')).toBeInTheDocument();
    expect(screen.getByText('6 sản phẩm')).toBeInTheDocument();

    expect(screen.getByText('Giao đến')).toBeInTheDocument();
    expect(screen.getByText('Nguyễn Văn A')).toBeInTheDocument();
    expect(screen.getByText('123 Lê Lợi, Q.1, TP.HCM')).toBeInTheDocument();
    expect(screen.getByText(/GHN Express/u)).toBeInTheDocument();
    expect(screen.getByText(/2 kiện/u)).toBeInTheDocument();

    expect(screen.getByText('Tiền hàng')).toBeInTheDocument();
    expect(screen.getByText('Mã giảm giá SALE10')).toBeInTheDocument();
    expect(screen.getByText(/-500\.000\s*₫/u)).toBeInTheDocument();
    expect(screen.getByText(/4\.500\.000\s*₫/u)).toBeInTheDocument();
    expect(screen.getByText('Thanh toán trước')).toBeInTheDocument();
    expect(screen.getByText(/1\.000\.000\s*₫/u)).toBeInTheDocument();
    expect(screen.getByText(/3\.500\.000\s*₫/u)).toBeInTheDocument();
    expect(screen.getByText(/450 điểm thành viên/u)).toBeInTheDocument();
    expect(screen.getByText('Giữ hàng trong 15 phút.')).toBeInTheDocument();
  });

  it('renders pickup mode with visitNote, free shipping, zero remaining balance, and action slot', async () => {
    const user = userEvent.setup();
    const handlePay = vi.fn();

    render(
      <OrderSummary
        items={fiveItems.slice(0, 2)}
        itemCount={3}
        fulfillmentMode="pickup"
        recipient="Flagship Store"
        address="42 Ly Tu Trong, HCMC"
        visitNote="Pickup window: Sat 14:00"
        shippingFeeVnd={0}
        totalVnd={3200000}
        upfrontDueVnd={3200000}
        remainingBalanceVnd={0}
        locale="en"
        action={
          <button type="button" onClick={handlePay}>
            Confirm order
          </button>
        }
      />,
    );

    expect(screen.getByText('Collect at store')).toBeInTheDocument();
    expect(screen.getByText('Pickup window: Sat 14:00')).toBeInTheDocument();
    expect(screen.getByText('Store pickup')).toBeInTheDocument();
    expect(screen.getByText('Free')).toBeInTheDocument();
    expect(screen.getByText('Pay at store')).toBeInTheDocument();
    expect(screen.getByText('None')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Confirm order' }));
    expect(handlePay).toHaveBeenCalledTimes(1);
  });

  it('never calls a broken amount free or paid', () => {
    const { container } = render(
      <OrderSummary
        items={fiveItems}
        itemCount={6}
        fulfillmentMode="courier"
        recipient="Nguyễn Văn A"
        address="123 Lê Lợi, Q.1, TP.HCM"
        shippingFeeVnd={Number.NaN}
        discountLines={[{ label: 'Mã giảm giá', amountVnd: Number.NaN }]}
        totalVnd={Number.NaN}
        upfrontDueVnd={Number.NaN}
        remainingBalanceVnd={Number.NaN}
      />,
    );

    expect(screen.queryByText('Miễn phí')).not.toBeInTheDocument();
    expect(screen.queryByText('Không còn')).not.toBeInTheDocument();
    expect(screen.getAllByText('—')).toHaveLength(5);
    expect(container.textContent).not.toMatch(/₫|NaN/u);
  });
});
