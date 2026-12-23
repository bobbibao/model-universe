import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { CartLine, type ICartLineItemData } from '../../../src/organisms/cart-line/cart-line';

const sampleItem: ICartLineItemData = {
  id: 'cart-1',
  name: 'Ferrari F40 1:18 Kyosho',
  href: '/shop/product/cart-1',
  imageUrl: 'https://example.com/f40.jpg',
  brandName: 'Kyosho',
  conditionBadge: '2hand / 96%',
  conditionTone: 'warning',
  unitPriceVnd: 4500000,
  listPriceVnd: 5000000,
  discountPercent: 10,
  lineTotalVnd: 9000000,
  quantity: 2,
  maxQuantity: 4,
};

describe('CartLine', () => {
  it('renders brand/condition badges, VND prices, quantity stepper, and >= 44px remove button', async () => {
    const user = userEvent.setup();
    const handleQty = vi.fn();
    const handleRemove = vi.fn();

    render(<CartLine item={sampleItem} onQuantityChange={handleQty} onRemove={handleRemove} />);

    expect(screen.getByText('Hãng: Kyosho')).toBeInTheDocument();
    expect(screen.getByText('2hand / 96%')).toBeInTheDocument();
    expect(screen.getByText(/4\.500\.000\s*₫/u)).toBeInTheDocument();
    expect(screen.getByText('-10%')).toBeInTheDocument();
    expect(screen.getByText(/9\.000\.000\s*₫/u)).toBeInTheDocument();

    const increaseButton = screen.getByRole('button', { name: 'Tăng số lượng Ferrari F40 1:18 Kyosho' });
    await user.click(increaseButton);
    expect(handleQty).toHaveBeenCalledWith(3);

    const removeButton = screen.getByRole('button', { name: 'Xóa Ferrari F40 1:18 Kyosho' });
    expect(removeButton).toHaveClass('min-h-11');
    await user.click(removeButton);
    expect(handleRemove).toHaveBeenCalledTimes(1);
  });

  it('renders status notice, reduce-to-stock action, and strikes through excluded line total', async () => {
    const user = userEvent.setup();
    const handleReduce = vi.fn();

    const { container } = render(
      <CartLine
        item={{
          ...sampleItem,
          quantity: 5,
          maxQuantity: 2,
          lineTotalVnd: 22500000,
          statusMessage: 'Only 2 left in stock',
          statusTone: 'warning',
          isExcluded: true,
        }}
        locale="en"
        reduceToStockLabel="Reduce to 2"
        onReduceToAvailableStock={handleReduce}
        onQuantityChange={vi.fn()}
        onRemove={vi.fn()}
      />,
    );

    expect(screen.getByRole('status')).toHaveTextContent('Only 2 left in stock');
    const struckTotals = container.querySelectorAll('s');
    const hasExcludedLineTotal = Array.from(struckTotals).some((node) => node.textContent.includes('22,500,000'));
    expect(hasExcludedLineTotal).toBe(true);

    const reduceButton = screen.getByRole('button', { name: 'Reduce to 2' });
    expect(reduceButton).toHaveClass('min-h-11');
    await user.click(reduceButton);
    expect(handleReduce).toHaveBeenCalledTimes(1);
  });

  it('disables stepper when item is unavailable and supports custom renderLink and memberPriceVnd', () => {
    render(
      <CartLine
        item={{
          ...sampleItem,
          listPriceVnd: undefined,
          discountPercent: undefined,
          memberPriceVnd: 4100000,
          isUnavailable: true,
          statusMessage: 'Tạm hết hàng',
        }}
        renderLink={({ href, className, children, 'aria-label': ariaLabel }) => (
          <a href={href} data-custom-link="yes" className={className} aria-label={ariaLabel}>
            {children}
          </a>
        )}
        onQuantityChange={vi.fn()}
        onRemove={vi.fn()}
      />,
    );

    expect(screen.getByRole('spinbutton')).toBeDisabled();
    expect(screen.getByText('Giá thành viên')).toBeInTheDocument();
    expect(screen.getByText(/4\.100\.000\s*₫/u)).toBeInTheDocument();
    const links = screen.getAllByRole('link');
    expect(links.length).toBe(2);
    for (const link of links) {
      expect(link).toHaveAttribute('data-custom-link', 'yes');
    }
  });
});
