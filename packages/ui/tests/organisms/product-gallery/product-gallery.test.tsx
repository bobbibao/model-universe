import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ProductGallery, type IProductGalleryImage } from '../../../src/organisms/product-gallery/product-gallery';

const sampleImages: readonly IProductGalleryImage[] = [
  { id: 'img-1', src: 'https://example.com/car-1.jpg', alt: 'Car front view' },
  { id: 'img-2', src: 'https://example.com/car-2.jpg', alt: 'Car side view' },
  { id: 'img-3', src: 'https://example.com/car-3.jpg', alt: 'Car rear view' },
];

describe('ProductGallery', () => {
  it('renders toolbar badge, counter, >= 44px controls, and switches images via thumbnails and prev/next buttons', async () => {
    const user = userEvent.setup();
    const handleIndexChange = vi.fn();

    render(
      <ProductGallery
        images={sampleImages}
        productName="Ferrari F40 1:18"
        toolbarLabel="Ảnh thực tế"
        onActiveIndexChange={handleIndexChange}
      />,
    );

    expect(screen.getByText('Ảnh thực tế')).toBeInTheDocument();
    expect(screen.getByText('1 / 3')).toBeInTheDocument();

    const prevButton = screen.getByRole('button', { name: 'Ảnh trước' });
    const nextButton = screen.getByRole('button', { name: 'Ảnh tiếp theo' });
    expect(prevButton).toHaveClass('min-h-11', 'min-w-11');
    expect(nextButton).toHaveClass('min-h-11', 'min-w-11');

    const thumb2 = screen.getByRole('button', { name: 'Ảnh 2' });
    expect(screen.getByRole('button', { name: 'Ảnh 1' })).toHaveAttribute('aria-pressed', 'true');
    expect(thumb2).toHaveAttribute('aria-pressed', 'false');

    await user.click(nextButton);
    expect(screen.getByText('2 / 3')).toBeInTheDocument();
    expect(thumb2).toHaveAttribute('aria-pressed', 'true');
    expect(handleIndexChange).toHaveBeenLastCalledWith(1);

    await user.click(prevButton);
    expect(screen.getByText('1 / 3')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Ảnh 3' }));
    expect(screen.getByText('3 / 3')).toBeInTheDocument();
  });

  it('supports horizontal touch swipes and ignores vertical scroll gestures', () => {
    render(<ProductGallery images={sampleImages} productName="Ferrari F40 1:18" />);

    const stageButton = screen.getByRole('button', { name: 'Phóng to ảnh' });

    // Vertical scroll gesture should NOT change image.
    fireEvent.touchStart(stageButton, { touches: [{ clientX: 200, clientY: 100 }] });
    fireEvent.touchEnd(stageButton, { changedTouches: [{ clientX: 210, clientY: 220 }] });
    expect(screen.getByText('1 / 3')).toBeInTheDocument();

    // Horizontal swipe left advances to next image.
    fireEvent.touchStart(stageButton, { touches: [{ clientX: 240, clientY: 100 }] });
    fireEvent.touchEnd(stageButton, { changedTouches: [{ clientX: 160, clientY: 105 }] });
    expect(screen.getByText('2 / 3')).toBeInTheDocument();

    // Click immediately following a swipe should not open lightbox.
    fireEvent.click(stageButton);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('opens Radix lightbox dialog with ArrowLeft/ArrowRight navigation and Escape close', async () => {
    const user = userEvent.setup();
    render(<ProductGallery images={sampleImages} productName="Ferrari F40 1:18" locale="en" />);

    await user.click(screen.getByRole('button', { name: 'Enlarge photo' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    await user.keyboard('{ArrowRight}');
    expect(screen.getAllByText('2 / 3').length).toBeGreaterThanOrEqual(1);

    await user.keyboard('{ArrowLeft}');
    expect(screen.getAllByText('1 / 3').length).toBeGreaterThanOrEqual(1);

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('handles empty images placeholder and sold-out overlay cleanly', () => {
    const { rerender } = render(
      <ProductGallery images={[]} productName="Empty Model" toolbarLabel="Actual photos" locale="en" />,
    );

    expect(screen.queryByText('Actual photos')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Empty Model' })).toBeDisabled();

    rerender(<ProductGallery images={[sampleImages[0]!]} productName="Sold Out Model" isSoldOut locale="en" />);
    expect(screen.getByText('Sold out')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Next photo' })).not.toBeInTheDocument();
  });
});
