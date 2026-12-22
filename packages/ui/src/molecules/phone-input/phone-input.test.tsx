import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { formatVnPhoneDisplay, isValidVnPhone, normalizePhoneDigits, PhoneInput } from './phone-input';

describe('Vietnamese phone helpers', () => {
  it('normalizes +84/84 prefixes and strips spaces and dashes', () => {
    expect(normalizePhoneDigits('+84 373 725 104')).toBe('0373725104');
    expect(normalizePhoneDigits('+84-373-725-104')).toBe('0373725104');
    expect(normalizePhoneDigits('84373725104')).toBe('0373725104');
    expect(normalizePhoneDigits('+84 28 3823 4567')).toBe('02838234567');
    expect(normalizePhoneDigits('0373-725.104')).toBe('0373725104');
  });

  it('formats Vietnamese mobile and landline numbers cleanly', () => {
    expect(formatVnPhoneDisplay('0373725104')).toBe('0373 725 104');
    expect(formatVnPhoneDisplay('+84 373 725 104')).toBe('0373 725 104');
    expect(formatVnPhoneDisplay('02838234567')).toBe('028 3823 4567');
    expect(formatVnPhoneDisplay('')).toBe('');
  });

  it('validates Vietnamese mobile and landline prefixes', () => {
    expect(isValidVnPhone('0373 725 104')).toBe(true);
    expect(isValidVnPhone('+84 909 123 456')).toBe(true);
    expect(isValidVnPhone('0581234567')).toBe(true);
    expect(isValidVnPhone('0781234567')).toBe(true);
    expect(isValidVnPhone('0881234567')).toBe(true);
    expect(isValidVnPhone('028 3823 4567')).toBe(true);
    expect(isValidVnPhone('0243823456')).toBe(true);

    expect(isValidVnPhone('0123456789')).toBe(false);
    expect(isValidVnPhone('0373725')).toBe(false);
    expect(isValidVnPhone('')).toBe(false);
  });
});

const ControlledPhoneInput = ({
  onEmit,
  countryPrefix,
}: {
  readonly onEmit?: ((normalized: string, formatted: string) => void) | undefined;
  readonly countryPrefix?: string | undefined;
}) => {
  const [phone, setPhone] = useState('');
  return (
    <PhoneInput
      aria-label="Phone number"
      value={phone}
      countryPrefix={countryPrefix}
      onValueChange={(normalized, formatted) => {
        setPhone(normalized);
        onEmit?.(normalized, formatted);
      }}
    />
  );
};

describe('PhoneInput', () => {
  it('sets tel attributes, normalizes pasted +84 numbers, and formats display', async () => {
    const user = userEvent.setup();
    const handleEmit = vi.fn();

    render(<ControlledPhoneInput onEmit={handleEmit} countryPrefix="+84" />);

    const input = screen.getByRole('textbox', { name: 'Phone number' });
    expect(input).toHaveAttribute('type', 'tel');
    expect(input).toHaveAttribute('inputMode', 'tel');
    expect(input).toHaveAttribute('autoComplete', 'tel');
    expect(screen.getByText('+84')).toBeInTheDocument();

    await user.click(input);
    await user.paste('+84 373 725 104');

    expect(input).toHaveValue('0373 725 104');
    expect(handleEmit).toHaveBeenLastCalledWith('0373725104', '0373 725 104');
  });

  it('respects shouldFormatDisplay=false and hasError', () => {
    render(
      <PhoneInput
        aria-label="Raw phone"
        value="0373725104"
        shouldFormatDisplay={false}
        hasError
        onValueChange={() => undefined}
      />,
    );

    const input = screen.getByRole('textbox', { name: 'Raw phone' });
    expect(input).toHaveValue('0373725104');
    expect(input).toHaveAttribute('aria-invalid', 'true');
  });
});
