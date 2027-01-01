import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { MoneyInput } from '../../../src/molecules/money-input/money-input';

const ControlledMoneyInput = ({
  initialVnd = null,
  locale = 'vi',
  minVnd = 0,
  maxVnd,
  quickAmountsVnd,
  onEmit,
}: {
  readonly initialVnd?: number | null | undefined;
  readonly locale?: 'vi' | 'en' | undefined;
  readonly minVnd?: number | undefined;
  readonly maxVnd?: number | undefined;
  readonly quickAmountsVnd?: readonly number[] | undefined;
  readonly onEmit?: ((nextVnd: number | null) => void) | undefined;
}) => {
  const [valueVnd, setValueVnd] = useState<number | null>(initialVnd);
  return (
    <MoneyInput
      aria-label="Amount VND"
      valueVnd={valueVnd}
      locale={locale}
      minVnd={minVnd}
      maxVnd={maxVnd}
      quickAmountsVnd={quickAmountsVnd}
      onValueVndChange={(nextVnd) => {
        setValueVnd(nextVnd);
        onEmit?.(nextVnd);
      }}
    />
  );
};

describe('MoneyInput', () => {
  it.each([
    ['1.250.000,00 ₫', '1.250.000'],
    ['1,250,000.00', '1.250.000'],
    ['13500.25', '13.500'],
    ['1.250.000', '1.250.000'],
    ['-1250000', ''],
  ])('reads %s, copied from elsewhere, as %s', async (copied, shown) => {
    const user = userEvent.setup();
    render(<ControlledMoneyInput />);
    await user.click(screen.getByRole('textbox'));
    await user.paste(copied);
    expect(screen.getByRole('textbox')).toHaveValue(shown);
  });

  it('formats whole VND integers by locale and uses numeric inputMode', () => {
    const { rerender } = render(
      <MoneyInput aria-label="Price" valueVnd={1_880_000} locale="vi" onValueVndChange={() => undefined} />,
    );

    const input = screen.getByRole('textbox', { name: 'Price' });
    expect(input).toHaveValue('1.880.000');
    expect(input).toHaveAttribute('inputMode', 'numeric');

    rerender(<MoneyInput aria-label="Price" valueVnd={1_880_000} locale="en" onValueVndChange={() => undefined} />);
    expect(input).toHaveValue('1,880,000');
  });

  it('never emits floats and parses formatted input cleanly to whole integers or null', async () => {
    const user = userEvent.setup();
    const emitted: (number | null)[] = [];

    render(
      <ControlledMoneyInput
        initialVnd={null}
        onEmit={(nextVnd) => {
          emitted.push(nextVnd);
        }}
      />,
    );

    const input = screen.getByRole('textbox', { name: 'Amount VND' });
    await user.type(input, '1880000');

    expect(input).toHaveValue('1.880.000');
    expect(emitted[emitted.length - 1]).toBe(1_880_000);
    expect(emitted.every((entry) => entry === null || Number.isInteger(entry))).toBe(true);

    await user.clear(input);
    expect(input).toHaveValue('');
    expect(emitted[emitted.length - 1]).toBeNull();
  });

  it('enforces maxVnd on input and minVnd on blur', async () => {
    const user = userEvent.setup();
    const handleEmit = vi.fn();

    render(<ControlledMoneyInput initialVnd={null} minVnd={100_000} maxVnd={500_000} onEmit={handleEmit} />);

    const input = screen.getByRole('textbox', { name: 'Amount VND' });
    await user.type(input, '900000');
    expect(input).toHaveValue('500.000');
    expect(handleEmit).toHaveBeenLastCalledWith(500_000);

    await user.clear(input);
    await user.type(input, '50000');
    await user.tab();
    expect(input).toHaveValue('100.000');
    expect(handleEmit).toHaveBeenLastCalledWith(100_000);
  });

  it('renders >= 44px quick-select VND pills and disables out-of-range amounts', async () => {
    const user = userEvent.setup();
    const handleEmit = vi.fn();

    render(
      <ControlledMoneyInput
        initialVnd={200_000}
        minVnd={100_000}
        maxVnd={1_000_000}
        quickAmountsVnd={[50_000, 200_000, 500_000, 2_000_000]}
        onEmit={handleEmit}
      />,
    );

    const lowPill = screen.getByRole('button', { name: '50.000 ₫' });
    const activePill = screen.getByRole('button', { name: '200.000 ₫' });
    const targetPill = screen.getByRole('button', { name: '500.000 ₫' });
    const highPill = screen.getByRole('button', { name: '2.000.000 ₫' });

    expect(lowPill).toBeDisabled();
    expect(highPill).toBeDisabled();
    expect(activePill).toHaveAttribute('aria-pressed', 'true');
    expect(targetPill).toHaveClass('min-h-11');

    await user.click(targetPill);
    expect(handleEmit).toHaveBeenCalledWith(500_000);
    expect(screen.getByRole('textbox', { name: 'Amount VND' })).toHaveValue('500.000');
    expect(targetPill).toHaveAttribute('aria-pressed', 'true');
  });

  it('leaves the field empty for a value that is not a number', () => {
    render(<MoneyInput valueVnd={Number.NaN} onValueVndChange={() => undefined} aria-label="Số tiền" />);
    expect(screen.getByRole('textbox', { name: 'Số tiền' })).toHaveValue('');
  });
});
