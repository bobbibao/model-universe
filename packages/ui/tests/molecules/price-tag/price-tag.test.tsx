import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PriceTag } from '../../../src/molecules/price-tag/price-tag';

describe('PriceTag', () => {
  it('renders regular whole VND price without deal chrome or invented discounts', () => {
    const { container } = render(<PriceTag priceVnd={1880000} />);

    expect(container.firstElementChild).toHaveAttribute('data-deal', 'regular');
    expect(screen.getByText('1.880.000')).toBeInTheDocument();
    expect(container.querySelector('small')?.textContent).toBe('₫');
    expect(container.querySelector('s')).toBeNull();
    expect(container.textContent).not.toContain('%');
  });

  it('renders sale deal with computed percent pill, struck list price, and prop-driven detail savings', () => {
    const { container } = render(
      <PriceTag
        priceVnd={2000000}
        salePriceVnd={1500000}
        size="detail"
        labels={{
          saleLabel: 'Giá ưu đãi',
          listLabel: 'Giá gốc',
          saveLabel: (saved) => `Tiết kiệm ${saved}`,
        }}
      />,
    );

    expect(container.firstElementChild).toHaveAttribute('data-deal', 'sale');
    expect(screen.getByText('Giá ưu đãi')).toBeInTheDocument();
    expect(screen.getByText('1.500.000')).toBeInTheDocument();
    expect(screen.getByText('-25%')).toBeInTheDocument();
    expect(screen.getByText('Giá gốc')).toBeInTheDocument();

    const struck = container.querySelector('s');
    expect(struck).not.toBeNull();
    expect(struck?.textContent).toMatch(/2\.000\.000\s*₫/u);
    expect(container.textContent).toMatch(/Tiết kiệm 500\.000\s*₫/u);
  });

  it('renders member deal only when memberPriceVnd is passed and salePriceVnd is not active', () => {
    const { container } = render(
      <PriceTag
        priceVnd={1000000}
        memberPriceVnd={880000}
        discountPercent={12}
        labels={{
          memberLabel: 'Giá thành viên',
          tooltipText: 'Ưu đãi hội viên',
        }}
      />,
    );

    expect(container.firstElementChild).toHaveAttribute('data-deal', 'member');
    expect(container.firstElementChild).toHaveAttribute('title', 'Ưu đãi hội viên');
    expect(screen.getByText('Giá thành viên')).toBeInTheDocument();
    expect(screen.getByText('880.000')).toBeInTheDocument();
    expect(screen.getByText('-12%')).toBeInTheDocument();
  });

  it('prefers salePriceVnd over memberPriceVnd and hides badge when shouldShowDiscountBadge is false', () => {
    const { container } = render(
      <PriceTag
        priceVnd={1000000}
        salePriceVnd={750000}
        memberPriceVnd={900000}
        shouldShowDiscountBadge={false}
        labels={{ saleLabel: 'Sale', memberLabel: 'Member' }}
      />,
    );

    expect(container.firstElementChild).toHaveAttribute('data-deal', 'sale');
    expect(screen.getByText('Sale')).toBeInTheDocument();
    expect(screen.queryByText('Member')).not.toBeInTheDocument();
    expect(screen.getByText('750.000')).toBeInTheDocument();
    expect(container.textContent).not.toContain('-25%');
  });

  it('supports English locale formatting', () => {
    const { container } = render(
      <PriceTag
        priceVnd={1000000}
        salePriceVnd={800000}
        locale="en"
        labels={{ saleLabel: 'Sale price', listLabel: 'List' }}
      />,
    );

    expect(screen.getByText('800,000')).toBeInTheDocument();
    expect(container.querySelector('s')?.textContent).toMatch(/₫\s*1,000,000/u);
  });

  it('shows a dash for a broken price and ignores a broken sale price', () => {
    const { container, rerender } = render(<PriceTag priceVnd={Number.NaN} salePriceVnd={900000} />);
    expect(container.textContent).toBe('—');

    rerender(<PriceTag priceVnd={1000000} salePriceVnd={Number.NaN} memberPriceVnd={Number.NaN} />);
    expect(container.textContent).toMatch(/^1\.000\.000\s*₫$/u);
  });
});
