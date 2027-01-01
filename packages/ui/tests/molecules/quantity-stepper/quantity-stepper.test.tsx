import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { QuantityStepper } from '../../../src/molecules/quantity-stepper/quantity-stepper';

const ControlledStepper = ({
  initial = 2,
  min = 1,
  max = 5,
  step = 1,
  onChange,
}: {
  readonly initial?: number | undefined;
  readonly min?: number | undefined;
  readonly max?: number | undefined;
  readonly step?: number | undefined;
  readonly onChange?: ((next: number) => void) | undefined;
}) => {
  const [value, setValue] = useState(initial);
  return (
    <QuantityStepper
      value={value}
      min={min}
      max={max}
      step={step}
      decreaseLabel="Decrease"
      increaseLabel="Increase"
      quantityLabel="Quantity"
      onValueChange={(next) => {
        setValue(next);
        onChange?.(next);
      }}
    />
  );
};

describe('QuantityStepper', () => {
  it('renders >= 44x44px increment/decrement buttons and enforces min/max bounds', async () => {
    const user = userEvent.setup();
    const handleChange = vi.fn();

    render(<ControlledStepper initial={1} min={1} max={3} onChange={handleChange} />);

    const decreaseButton = screen.getByRole('button', { name: 'Decrease' });
    const increaseButton = screen.getByRole('button', { name: 'Increase' });
    const input = screen.getByRole('spinbutton', { name: 'Quantity' });

    expect(decreaseButton).toHaveClass('min-h-11', 'min-w-11');
    expect(increaseButton).toHaveClass('min-h-11', 'min-w-11');
    expect(input).toHaveAttribute('inputMode', 'numeric');
    expect(decreaseButton).toBeDisabled();
    expect(increaseButton).not.toBeDisabled();

    await user.click(increaseButton);
    expect(input).toHaveValue('2');
    expect(handleChange).toHaveBeenLastCalledWith(2);

    await user.click(increaseButton);
    expect(input).toHaveValue('3');
    expect(increaseButton).toBeDisabled();

    await user.click(decreaseButton);
    expect(input).toHaveValue('2');
  });

  it('supports keyboard ArrowUp, ArrowDown, Home, and End navigation', async () => {
    const user = userEvent.setup();
    render(<ControlledStepper initial={2} min={1} max={10} step={2} />);

    const input = screen.getByRole('spinbutton', { name: 'Quantity' });
    await user.click(input);

    await user.keyboard('{ArrowUp}');
    expect(input).toHaveValue('4');

    await user.keyboard('{ArrowDown}');
    expect(input).toHaveValue('2');

    await user.keyboard('{End}');
    expect(input).toHaveValue('10');

    await user.keyboard('{Home}');
    expect(input).toHaveValue('1');
  });

  it('clamps typed values to whole integers within [min, max]', async () => {
    const user = userEvent.setup();
    render(<ControlledStepper initial={2} min={2} max={8} />);

    const input = screen.getByRole('spinbutton', { name: 'Quantity' });
    await user.clear(input);
    await user.type(input, '99');
    expect(input).toHaveValue('8');

    await user.clear(input);
    await user.type(input, '1');
    await user.tab();
    expect(input).toHaveValue('2');
  });

  it('disables all controls when isDisabled is true', () => {
    render(
      <QuantityStepper
        value={2}
        min={1}
        max={5}
        isDisabled
        decreaseLabel="Decrease"
        increaseLabel="Increase"
        quantityLabel="Quantity"
        onValueChange={() => undefined}
      />,
    );

    expect(screen.getByRole('button', { name: 'Decrease' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Increase' })).toBeDisabled();
    expect(screen.getByRole('spinbutton', { name: 'Quantity' })).toBeDisabled();
  });

  it('shows a quantity above the limit as it is and only brings it back when changed', async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn<(next: number) => void>();
    render(
      <QuantityStepper value={5} max={3} onValueChange={onValueChange} decreaseLabel="Giảm" increaseLabel="Tăng" />,
    );

    expect(screen.getByRole('spinbutton')).toHaveValue('5');
    expect(screen.getByRole('button', { name: 'Tăng' })).toBeDisabled();
    expect(onValueChange).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Giảm' }));
    expect(onValueChange).toHaveBeenCalledWith(3);
  });
});
