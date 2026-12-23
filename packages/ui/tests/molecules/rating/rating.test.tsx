import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Rating } from '../../../src/molecules/rating/rating';

describe('Rating', () => {
  it('renders read-only fractional stars, localized score, compact review count, and accessible img label', () => {
    const { container } = render(
      <Rating value={4.8} locale="vi" shouldShowValue reviewCount={1234} label="4,8 trên 5 sao từ 1,2k đánh giá" />,
    );

    const ratingImg = screen.getByRole('img', { name: '4,8 trên 5 sao từ 1,2k đánh giá' });
    expect(ratingImg).toBeInTheDocument();
    expect(ratingImg).toHaveTextContent('4,8');
    expect(ratingImg).toHaveTextContent('(1,2k)');

    const stars = container.querySelectorAll('[data-star-state]');
    expect(stars).toHaveLength(5);
    expect(stars[0]).toHaveAttribute('data-star-state', 'filled');
    expect(stars[3]).toHaveAttribute('data-star-state', 'filled');
    expect(stars[4]).toHaveAttribute('data-star-state', 'partial');
    expect(stars[4]).toHaveAttribute('data-fill-percent', '80');
  });

  it('formats English score and compact count cleanly', () => {
    render(<Rating value={3.5} locale="en" shouldShowValue reviewCount={2500} label="3.5 out of 5 stars" />);

    const ratingImg = screen.getByRole('img', { name: '3.5 out of 5 stars' });
    expect(ratingImg).toHaveTextContent('3.5');
    expect(ratingImg).toHaveTextContent('(2.5k)');
  });

  it('supports interactive radiogroup selection with >= 44px touch targets and click events', async () => {
    const user = userEvent.setup();
    const handleValueChange = vi.fn();

    render(
      <Rating value={3} label="Chọn đánh giá" onValueChange={handleValueChange} starLabel={(star) => `${star} sao`} />,
    );

    const group = screen.getByRole('radiogroup', { name: 'Chọn đánh giá' });
    expect(group).toBeInTheDocument();

    const radios = screen.getAllByRole('radio');
    expect(radios).toHaveLength(5);
    expect(radios[2]).toHaveAttribute('aria-checked', 'true');
    expect(radios[2]).toHaveClass('min-h-11', 'min-w-11');

    await user.click(screen.getByRole('radio', { name: '5 sao' }));
    expect(handleValueChange).toHaveBeenCalledWith(5);
  });

  it('supports ArrowLeft, ArrowRight, ArrowUp, ArrowDown, Home, and End keyboard navigation', async () => {
    const user = userEvent.setup();
    const handleValueChange = vi.fn();

    render(
      <Rating value={3} label="Rate product" onValueChange={handleValueChange} starLabel={(star) => `${star} stars`} />,
    );

    const starThree = screen.getByRole('radio', { name: '3 stars' });
    starThree.focus();

    await user.keyboard('{ArrowRight}');
    expect(handleValueChange).toHaveBeenLastCalledWith(4);
    expect(screen.getByRole('radio', { name: '4 stars' })).toHaveFocus();

    await user.keyboard('{ArrowUp}');
    expect(handleValueChange).toHaveBeenLastCalledWith(5);
    expect(screen.getByRole('radio', { name: '5 stars' })).toHaveFocus();

    await user.keyboard('{ArrowLeft}');
    expect(handleValueChange).toHaveBeenLastCalledWith(4);

    await user.keyboard('{ArrowDown}');
    expect(handleValueChange).toHaveBeenLastCalledWith(3);

    await user.keyboard('{Home}');
    expect(handleValueChange).toHaveBeenLastCalledWith(1);
    expect(screen.getByRole('radio', { name: '1 stars' })).toHaveFocus();

    await user.keyboard('{End}');
    expect(handleValueChange).toHaveBeenLastCalledWith(5);
    expect(screen.getByRole('radio', { name: '5 stars' })).toHaveFocus();
  });

  it('prevents interaction when isDisabled is true', async () => {
    const user = userEvent.setup();
    const handleValueChange = vi.fn();

    render(
      <Rating
        value={4}
        label="Disabled rating"
        isDisabled
        onValueChange={handleValueChange}
        starLabel={(star) => `${star} stars`}
      />,
    );

    const starFive = screen.getByRole('radio', { name: '5 stars' });
    expect(starFive).toBeDisabled();
    await user.click(starFive);
    expect(handleValueChange).not.toHaveBeenCalled();
  });
});
