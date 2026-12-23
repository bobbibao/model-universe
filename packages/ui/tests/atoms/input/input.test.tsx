import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createRef } from 'react';
import { describe, expect, it } from 'vitest';
import { Input } from '../../../src/atoms/input/input';

describe('Input', () => {
  it('renders a >= 44px input and forwards ref and typing events', async () => {
    const user = userEvent.setup();
    const ref = createRef<HTMLInputElement>();

    render(<Input ref={ref} aria-label="Full name" placeholder="Name" />);

    const input = screen.getByRole('textbox', { name: 'Full name' });
    expect(input).toHaveClass('min-h-11');
    expect(ref.current).toBe(input);

    await user.type(input, 'Nguyen Van A');
    expect(input).toHaveValue('Nguyen Van A');
  });

  it('defaults inputMode="numeric" for whole non-negative number inputs unless caller overrides', () => {
    const { rerender } = render(<Input aria-label="Quantity" type="number" min={0} />);

    const input = screen.getByRole('spinbutton', { name: 'Quantity' });
    expect(input).toHaveAttribute('inputMode', 'numeric');

    rerender(<Input aria-label="Quantity" type="number" min={0} step="0.5" />);
    expect(input).not.toHaveAttribute('inputMode');

    rerender(<Input aria-label="Quantity" type="number" min={-1} />);
    expect(input).not.toHaveAttribute('inputMode');

    rerender(<Input aria-label="Quantity" type="number" min={0} inputMode="decimal" />);
    expect(input).toHaveAttribute('inputMode', 'decimal');
  });

  it('sets aria-invalid and error border classes when hasError is true', () => {
    render(<Input aria-label="Email" hasError />);

    const input = screen.getByRole('textbox', { name: 'Email' });
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveClass('border-danger');
  });

  it('renders leading and trailing addons with padded input', () => {
    render(
      <Input
        aria-label="Price"
        leadingAddon={<span data-testid="prefix">#</span>}
        trailingAddon={<span data-testid="suffix">VND</span>}
      />,
    );

    const input = screen.getByRole('textbox', { name: 'Price' });
    expect(input).toHaveClass('pl-10', 'pr-10');
    expect(screen.getByTestId('prefix')).toBeInTheDocument();
    expect(screen.getByTestId('suffix')).toBeInTheDocument();
  });
});
