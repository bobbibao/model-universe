import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Breadcrumb } from '../../../src/molecules/breadcrumb/breadcrumb';

describe('Breadcrumb', () => {
  it('renders links for preceding items and marks the final item as current page', () => {
    render(
      <Breadcrumb
        items={[{ label: 'Home', href: '/' }, { label: 'Shop', href: '/cua-hang' }, { label: 'Sazabi Ver.Ka' }]}
      />,
    );

    expect(screen.getByRole('navigation', { name: 'Đường dẫn trang' })).toBeInTheDocument();

    const homeLink = screen.getByRole('link', { name: 'Home' });
    expect(homeLink).toHaveAttribute('href', '/');

    const shopLink = screen.getByRole('link', { name: 'Shop' });
    expect(shopLink).toHaveAttribute('href', '/cua-hang');

    const current = screen.getByText('Sazabi Ver.Ka');
    expect(current).toHaveAttribute('aria-current', 'page');
    expect(current).toHaveClass('font-medium', 'text-ink');
  });

  it('supports custom renderLink, button items, and custom separators', async () => {
    const user = userEvent.setup();
    const handleClick = vi.fn();

    render(
      <Breadcrumb
        ariaLabel="Store path"
        separator="/"
        items={[
          { key: 'store', label: 'Store', href: '/store' },
          { key: 'filter', label: 'Master Grade', onClick: handleClick },
          { key: 'sku', label: 'Nu Gundam' },
        ]}
        renderLink={({ href, className, children }) => (
          <a href={href} data-testid="custom-link" className={className}>
            {children}
          </a>
        )}
      />,
    );

    expect(screen.getByRole('navigation', { name: 'Store path' })).toBeInTheDocument();
    expect(screen.getByTestId('custom-link')).toHaveAttribute('href', '/store');
    expect(screen.getAllByText('/')).toHaveLength(2);

    await user.click(screen.getByRole('button', { name: 'Master Grade' }));
    expect(handleClick).toHaveBeenCalledTimes(1);
  });

  it('returns null when items is empty', () => {
    const { container } = render(<Breadcrumb items={[]} />);
    expect(container.firstChild).toBeNull();
  });
});
