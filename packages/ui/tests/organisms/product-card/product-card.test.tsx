import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ProductCard, type IProductCardData } from '../../../src/organisms/product-card/product-card';

const sampleProduct: IProductCardData = {
  id: 'prod-1',
  name: 'Porsche 911 GT3 RS 1:18',
  href: '/shop/product/prod-1',
  imageUrl: 'https://example.com/porsche.jpg',
  brandName: 'AUTOart',
  priceVnd: 5000000,
  salePriceVnd: 4250000,
  discountPercent: 15,
  rating: 4.9,
  reviewCount: 24,
  soldCount: 1500,
  stock: 2,
  isFreeShipping: true,
  conditionBadge: 'Mới 100%',
  conditionTone: 'brand',
  tags: ['1:18', 'Diecast'],
};

describe('ProductCard', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('renders product metadata, badges, rating, price, scarce stock, and freeship chip', () => {
    render(<ProductCard product={sampleProduct} onToggleSave={vi.fn()} onAddToCart={vi.fn()} />);

    expect(screen.getByRole('heading', { name: 'Porsche 911 GT3 RS 1:18' })).toBeInTheDocument();
    expect(screen.getByText('AUTOart')).toBeInTheDocument();
    expect(screen.getByText('Mới 100%')).toBeInTheDocument();
    expect(screen.getByText('-15%')).toBeInTheDocument();
    expect(screen.getByText('Freeship')).toBeInTheDocument();
    expect(screen.getByText('1:18')).toBeInTheDocument();
    expect(screen.getByText('Diecast')).toBeInTheDocument();
    expect(screen.getByText('4.250.000')).toBeInTheDocument();
    expect(screen.getByText(/Đã bán 1,5k/u)).toBeInTheDocument();
    expect(screen.getByText('Chỉ còn 2')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: '4.9 trên 5 sao từ 24 người mua' })).toBeInTheDocument();
  });

  it('shows the rank of a best seller beside the other badges', () => {
    render(<ProductCard product={{ ...sampleProduct, stock: 0 }} rank={1} />);

    const rank = screen.getByText('01');
    expect(rank.parentElement).toContainElement(screen.getByText('Mới 100%'));
    expect(rank.parentElement).toContainElement(screen.getByText('Hết hàng'));
  });

  it('triggers add-to-cart callback with brief added feedback and accessible >= 44px save button', () => {
    vi.useFakeTimers();
    const handleAdd = vi.fn(() => true);
    const handleSave = vi.fn();

    render(<ProductCard product={sampleProduct} isSaved={false} onToggleSave={handleSave} onAddToCart={handleAdd} />);

    const saveButton = screen.getByRole('button', { name: 'Lưu Porsche 911 GT3 RS 1:18' });
    expect(saveButton).toHaveClass('min-h-11', 'min-w-11');
    expect(saveButton).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(saveButton);
    expect(handleSave).toHaveBeenCalledWith(sampleProduct);

    const addButton = screen.getByRole('button', { name: 'Thêm vào giỏ Porsche 911 GT3 RS 1:18' });
    fireEvent.click(addButton);
    expect(handleAdd).toHaveBeenCalledWith(sampleProduct);
    expect(screen.getByRole('button', { name: 'Đã thêm! Porsche 911 GT3 RS 1:18' })).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(1500);
    });
    expect(screen.getByRole('button', { name: 'Thêm vào giỏ Porsche 911 GT3 RS 1:18' })).toBeInTheDocument();
  });

  it('renders custom renderLink, fromPriceVnd, and custom footerAction slot', async () => {
    const user = userEvent.setup();
    const handleCustomClick = vi.fn();

    render(
      <ProductCard
        product={{
          ...sampleProduct,
          fromPriceVnd: 3900000,
          salePriceVnd: undefined,
          discountPercent: undefined,
        }}
        renderLink={({ href, className, children, 'aria-label': ariaLabel }) => (
          <a href={href} data-router-link="true" className={className} aria-label={ariaLabel}>
            {children}
          </a>
        )}
        footerAction={
          <button type="button" onClick={handleCustomClick}>
            Chọn tình trạng
          </button>
        }
      />,
    );

    const links = screen.getAllByRole('link');
    expect(links.length).toBeGreaterThanOrEqual(2);
    for (const link of links) {
      expect(link).toHaveAttribute('data-router-link', 'true');
      expect(link).toHaveAttribute('href', '/shop/product/prod-1');
    }
    expect(screen.getByText(/Từ 3\.900\.000\s*₫/u)).toBeInTheDocument();
    expect(screen.getByText('Còn tình trạng khác')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Chọn tình trạng' }));
    expect(handleCustomClick).toHaveBeenCalledTimes(1);
  });

  it('renders countdown when sale ends within 3 days and hides freeship/discount when sold out', () => {
    const soonEndsAt = new Date(Date.now() + 2 * 3_600_000).toISOString();
    const { rerender } = render(<ProductCard product={{ ...sampleProduct, discountEndsAt: soonEndsAt }} locale="en" />);

    expect(screen.getByText('Ends in')).toBeInTheDocument();
    expect(screen.getByText('Free shipping')).toBeInTheDocument();

    rerender(<ProductCard product={{ ...sampleProduct, isSoldOut: true, stock: 0 }} locale="en" />);
    expect(screen.getByText('Sold out')).toBeInTheDocument();
    expect(screen.getByText('Out of stock')).toBeInTheDocument();
    expect(screen.queryByText('Free shipping')).not.toBeInTheDocument();
    expect(screen.queryByText('-15%')).not.toBeInTheDocument();
  });
});
