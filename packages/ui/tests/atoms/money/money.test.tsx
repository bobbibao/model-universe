import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Money } from '../../../src/atoms/money/money';

describe('Money', () => {
  it('formats whole VND integer in Vietnamese locale with tabular-nums', () => {
    const { container } = render(<Money amountVnd={1880000} />);
    const element = container.querySelector('span');
    expect(element).toHaveClass('tabular-nums');
    expect(element?.textContent).toMatch(/1\.880\.000\s*₫/u);
  });

  it('formats whole VND integer in English locale', () => {
    const { container } = render(<Money amountVnd={1880000} locale="en" />);
    expect(container.textContent).toMatch(/₫\s*1,880,000/u);
  });

  it('splits currency into a small tag when isSplitCurrency is true', () => {
    const { container } = render(<Money amountVnd={1880000} isSplitCurrency tone="price" size="lg" />);
    const small = container.querySelector('small');
    expect(small).not.toBeNull();
    expect(small?.textContent).toBe('₫');
    expect(screen.getByText('1.880.000')).toBeInTheDocument();
  });

  it('renders strikethrough <s> element when isStrikethrough is true', () => {
    const { container } = render(<Money amountVnd={2150000} isStrikethrough tone="muted" />);
    const struck = container.querySelector('s');
    expect(struck).not.toBeNull();
    expect(struck).toHaveClass('line-through');
  });

  it('formats compact VND and explicit positive/negative signs cleanly', () => {
    const { rerender, container } = render(<Money amountVnd={2500000} isCompact locale="vi" />);
    expect(container.textContent).toBe('2,5 tr');

    rerender(<Money amountVnd={150000} showSign locale="vi" />);
    expect(container.textContent).toMatch(/^\+150\.000\s*₫$/u);

    rerender(<Money amountVnd={-75000} showSign locale="vi" />);
    expect(container.textContent).toMatch(/^-75\.000\s*₫$/u);

    rerender(<Money amountVnd={0} showSign locale="vi" />);
    expect(container.textContent).toMatch(/^0\s*₫$/u);
  });

  it('shows a dash, never 0, for an amount that is not a finite number', () => {
    for (const amount of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      for (const isCompact of [false, true]) {
        const { container, unmount } = render(
          <Money amountVnd={amount} isCompact={isCompact} isSplitCurrency showSign />,
        );
        expect(container.textContent).toBe('—');
        unmount();
      }
    }
  });
});
