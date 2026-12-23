import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { StoreLayout } from '../../../src/templates/store-layout/store-layout';

describe('StoreLayout', () => {
  it('renders skip-to-content link targeting main and all provided slots', () => {
    const { container } = render(
      <StoreLayout
        skipToContentLabel="Bỏ qua đến nội dung chính"
        announcementBar={<div>Freeship đơn từ 500k</div>}
        header={<header>Model Universe Header</header>}
        footer={<footer>Model Universe Footer</footer>}
        mobileNav={<nav aria-label="Điều hướng di động">Mobile Nav</nav>}
        floatingSlot={<button type="button">Liên hệ nhanh</button>}
      >
        <section>Storefront catalog</section>
      </StoreLayout>,
    );

    const skipLink = screen.getByRole('link', { name: 'Bỏ qua đến nội dung chính' });
    expect(skipLink).toHaveAttribute('href', '#main-content');

    const main = screen.getByRole('main');
    expect(main).toHaveAttribute('id', 'main-content');
    expect(main).toHaveTextContent('Storefront catalog');

    expect(screen.getByText('Freeship đơn từ 500k')).toBeInTheDocument();
    expect(screen.getByText('Model Universe Header')).toBeInTheDocument();
    expect(screen.getByText('Model Universe Footer')).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Điều hướng di động' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Liên hệ nhanh' })).toBeInTheDocument();

    const root = container.querySelector('[data-slot="store-layout"]');
    expect(root).toHaveClass('bg-paper', 'text-ink', 'min-h-screen', 'pb-20');
  });

  it('omits optional slots and mobile bottom padding when mobileNav is absent', () => {
    const { container } = render(
      <StoreLayout mainId="shop-main">
        <div>Main content only</div>
      </StoreLayout>,
    );

    expect(screen.getByRole('link', { name: 'Bỏ qua đến nội dung chính' })).toHaveAttribute('href', '#shop-main');
    expect(screen.getByRole('main')).toHaveAttribute('id', 'shop-main');
    expect(container.querySelector('[data-slot="store-announcement-bar"]')).toBeNull();
    expect(container.querySelector('[data-slot="store-header"]')).toBeNull();
    expect(container.querySelector('[data-slot="store-footer"]')).toBeNull();
    expect(container.querySelector('[data-slot="store-mobile-nav"]')).toBeNull();
    expect(container.querySelector('[data-slot="store-floating"]')).toBeNull();

    const root = container.querySelector('[data-slot="store-layout"]');
    expect(root).not.toHaveClass('pb-20');
  });
});
