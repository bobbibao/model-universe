import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createRef } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { Button } from '../../../src/atoms/button/button';

describe('Button', () => {
  it('defaults type to button and enforces >= 44px touch target classes', async () => {
    const user = userEvent.setup();
    const handleClick = vi.fn();
    const ref = createRef<HTMLButtonElement>();

    render(
      <Button ref={ref} onClick={handleClick}>
        Save
      </Button>,
    );

    const button = screen.getByRole('button', { name: 'Save' });
    expect(button).toHaveAttribute('type', 'button');
    expect(button).toHaveClass('min-h-11');
    expect(button).toHaveClass('bg-brand');
    expect(ref.current).toBe(button);

    await user.click(button);
    expect(handleClick).toHaveBeenCalledTimes(1);
  });

  it('applies variant, size, and full-width classes while keeping >= 44px touch target', () => {
    render(
      <Button variant="link" size="sm" isFullWidth>
        View all
      </Button>,
    );

    const button = screen.getByRole('button', { name: 'View all' });
    expect(button).toHaveClass('min-h-11');
    expect(button).toHaveClass('px-1');
    expect(button).toHaveClass('w-full');
  });

  it('disables interaction and sets aria-busy when isLoading is true', async () => {
    const user = userEvent.setup();
    const handleClick = vi.fn();

    render(
      <Button isLoading onClick={handleClick}>
        Submitting
      </Button>,
    );

    const button = screen.getByRole('button', { name: 'Submitting' });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute('aria-busy', 'true');
    expect(button.querySelector('[data-slot="button-spinner"]')).not.toBeNull();

    await user.click(button);
    expect(handleClick).not.toHaveBeenCalled();
  });

  it('renders leading and trailing icons when not loading', () => {
    render(
      <Button leadingIcon={<span data-testid="lead">+</span>} trailingIcon={<span data-testid="trail">&rarr;</span>}>
        Add
      </Button>,
    );

    expect(screen.getByTestId('lead')).toBeInTheDocument();
    expect(screen.getByTestId('trail')).toBeInTheDocument();
  });

  it('supports polymorphic rendering via asChild without injecting type="button"', () => {
    render(
      <Button asChild variant="navy" size="lg" trailingIcon={<span data-testid="trail-icon">&rarr;</span>}>
        <a href="/workspace">Go to workspace</a>
      </Button>,
    );

    const link = screen.getByRole('link', { name: /Go to workspace/i });
    expect(link).toHaveAttribute('href', '/workspace');
    expect(link).not.toHaveAttribute('type');
    expect(link).toHaveClass('bg-navy-950');
    expect(link).toHaveClass('min-h-12');
    expect(screen.getByTestId('trail-icon')).toBeInTheDocument();
  });
});
