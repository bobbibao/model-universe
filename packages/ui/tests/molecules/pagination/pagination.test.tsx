import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Pagination, buildPaginationRange } from '../../../src/molecules/pagination/pagination';

describe('buildPaginationRange', () => {
  it('returns empty array when totalPages is less than 1', () => {
    expect(buildPaginationRange(1, 0)).toEqual([]);
    expect(buildPaginationRange(1, -3)).toEqual([]);
  });

  it('expands single-page gaps and inserts ellipsis for wider gaps', () => {
    expect(buildPaginationRange(1, 1)).toEqual([1]);
    expect(buildPaginationRange(3, 5)).toEqual([1, 2, 3, 4, 5]);
    expect(buildPaginationRange(1, 5)).toEqual([1, 2, 'ellipsis', 5]);
    expect(buildPaginationRange(5, 10)).toEqual([1, 'ellipsis', 4, 5, 6, 'ellipsis', 10]);
    expect(buildPaginationRange(4, 10)).toEqual([1, 2, 3, 4, 5, 'ellipsis', 10]);
    expect(buildPaginationRange(5, 12, 2)).toEqual([1, 2, 3, 4, 5, 6, 7, 'ellipsis', 12]);
  });

  it('clamps out-of-range page numbers safely', () => {
    expect(buildPaginationRange(-5, 6)).toEqual([1, 2, 'ellipsis', 6]);
    expect(buildPaginationRange(99, 6)).toEqual([1, 'ellipsis', 5, 6]);
  });
});

describe('Pagination', () => {
  it('renders >= 44px page and direction buttons, marks active page, and triggers onPageChange', async () => {
    const user = userEvent.setup();
    const handlePageChange = vi.fn();

    render(
      <Pagination page={3} totalPages={8} shouldShowFirstLast summary="Page 3 of 8" onPageChange={handlePageChange} />,
    );

    expect(screen.getByRole('navigation', { name: 'Phân trang' })).toBeInTheDocument();
    expect(screen.getByText('Page 3 of 8')).toBeInTheDocument();

    const activeButton = screen.getByRole('button', { name: 'Trang 3' });
    expect(activeButton).toHaveAttribute('aria-current', 'page');
    expect(activeButton).toHaveClass('min-h-11', 'min-w-11');

    const previousButton = screen.getByRole('button', { name: 'Trước' });
    const nextButton = screen.getByRole('button', { name: 'Sau' });
    const firstButton = screen.getByRole('button', { name: 'Trang đầu' });
    const lastButton = screen.getByRole('button', { name: 'Trang cuối' });

    for (const button of [previousButton, nextButton, firstButton, lastButton]) {
      expect(button).toHaveClass('min-h-11', 'min-w-11');
    }

    await user.click(activeButton);
    expect(handlePageChange).not.toHaveBeenCalled();

    await user.click(previousButton);
    expect(handlePageChange).toHaveBeenCalledWith(2);

    await user.click(nextButton);
    expect(handlePageChange).toHaveBeenCalledWith(4);

    await user.click(firstButton);
    expect(handlePageChange).toHaveBeenCalledWith(1);

    await user.click(lastButton);
    expect(handlePageChange).toHaveBeenCalledWith(8);

    await user.click(screen.getByRole('button', { name: 'Trang 4' }));
    expect(handlePageChange).toHaveBeenCalledWith(4);
  });

  it('disables boundary buttons at first and last pages and respects isDisabled', () => {
    const { rerender } = render(<Pagination page={1} totalPages={5} shouldShowFirstLast onPageChange={vi.fn()} />);

    expect(screen.getByRole('button', { name: 'Trang đầu' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Trước' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Sau' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Trang cuối' })).toBeEnabled();

    rerender(<Pagination page={5} totalPages={5} shouldShowFirstLast onPageChange={vi.fn()} />);

    expect(screen.getByRole('button', { name: 'Sau' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Trang cuối' })).toBeDisabled();

    rerender(<Pagination page={2} totalPages={5} isDisabled onPageChange={vi.fn()} />);

    expect(screen.getByRole('button', { name: 'Trang 1' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Trước' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Sau' })).toBeDisabled();
  });

  it('returns null when totalPages is 0', () => {
    const { container } = render(<Pagination page={1} totalPages={0} onPageChange={vi.fn()} />);
    expect(container.firstChild).toBeNull();
  });
});
