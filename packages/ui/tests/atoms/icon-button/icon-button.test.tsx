import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { IconButton } from '../../../src/atoms/icon-button/icon-button';

describe('IconButton', () => {
  it('renders an accessible button with required aria-label and >= 44x44px size', async () => {
    const user = userEvent.setup();
    const handleClick = vi.fn();

    render(
      <IconButton aria-label="Toggle theme" onClick={handleClick}>
        <span aria-hidden="true">*</span>
      </IconButton>,
    );

    const button = screen.getByRole('button', { name: 'Toggle theme' });
    expect(button).toHaveAttribute('type', 'button');
    expect(button).toHaveClass('h-11', 'w-11', 'min-h-11', 'min-w-11', 'rounded-control');

    await user.click(button);
    expect(handleClick).toHaveBeenCalledTimes(1);
  });

  it('supports circle shape, lg size, and loading state', () => {
    render(
      <IconButton aria-label="Refresh view" variant="primary" size="lg" shape="circle" isLoading>
        <span data-testid="icon">R</span>
      </IconButton>,
    );

    const button = screen.getByRole('button', { name: 'Refresh view' });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute('aria-busy', 'true');
    expect(button).toHaveClass('h-12', 'w-12', 'rounded-full', 'bg-brand');
    expect(screen.queryByTestId('icon')).not.toBeInTheDocument();
  });

  it('supports polymorphic rendering via asChild', () => {
    render(
      <IconButton asChild aria-label="External link" variant="secondary">
        <a href="https://example.com">
          <span aria-hidden="true">&nearr;</span>
        </a>
      </IconButton>,
    );

    const link = screen.getByRole('link', { name: 'External link' });
    expect(link).toHaveAttribute('href', 'https://example.com');
    expect(link).not.toHaveAttribute('type');
    expect(link).toHaveClass('h-11', 'w-11');
  });
});
