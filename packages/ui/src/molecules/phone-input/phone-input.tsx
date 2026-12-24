'use client';

import { type ChangeEvent, type FocusEventHandler, type JSX, type Ref } from 'react';
import { Icon } from '../../atoms/icon';
import { Input } from '../../atoms/input';
import { cn } from '../../lib/cn';

const VN_PHONE_REGEX = /^0(?:[35789]\d{8}|2\d{8,9})$/;

/** Strips non-digits and converts a Vietnamese +84/84 country prefix to leading 0 when 9-10 local digits follow. */
export const normalizePhoneDigits = (raw: string): string => {
  const digits = raw.replace(/\D+/g, '');
  if (digits.startsWith('84') && digits.length >= 11 && digits.length <= 12) {
    return `0${digits.slice(2)}`;
  }
  return digits;
};

/** Formats a Vietnamese phone number for readable display (e.g. `0912 345 678`, or `028 3823 4567` for 11-digit landlines). */
export const formatVnPhoneDisplay = (raw: string): string => {
  const digits = normalizePhoneDigits(raw);
  if (digits.length === 0) {
    return '';
  }
  if (digits.startsWith('02') && digits.length === 11) {
    return `${digits.slice(0, 3)} ${digits.slice(3, 7)} ${digits.slice(7)}`;
  }
  if (digits.length <= 4) {
    return digits;
  }
  if (digits.length <= 7) {
    return `${digits.slice(0, 4)} ${digits.slice(4)}`;
  }
  return `${digits.slice(0, 4)} ${digits.slice(4, 7)} ${digits.slice(7)}`;
};

export const isValidVnPhone = (raw: string): boolean => VN_PHONE_REGEX.test(normalizePhoneDigits(raw));

export interface IPhoneInputProps {
  readonly value: string;
  readonly onValueChange: (normalized: string, formatted: string) => void;
  readonly countryPrefix?: string | undefined;
  readonly shouldFormatDisplay?: boolean | undefined;
  readonly hasError?: boolean | undefined;
  readonly id?: string | undefined;
  readonly name?: string | undefined;
  readonly placeholder?: string | undefined;
  readonly disabled?: boolean | undefined;
  readonly required?: boolean | undefined;
  readonly 'aria-label'?: string | undefined;
  readonly 'aria-describedby'?: string | undefined;
  readonly className?: string | undefined;
  readonly ref?: Ref<HTMLInputElement> | undefined;
  readonly onBlur?: FocusEventHandler<HTMLInputElement> | undefined;
}

export const PhoneInput = ({
  value,
  onValueChange,
  countryPrefix,
  shouldFormatDisplay = true,
  hasError = false,
  id,
  name,
  placeholder = '0912 345 678',
  disabled: isDisabled = false,
  required: isRequired,
  'aria-label': ariaLabel,
  'aria-describedby': ariaDescribedBy,
  className,
  ref,
  onBlur,
}: IPhoneInputProps): JSX.Element => {
  const hasCountryPrefix = countryPrefix !== undefined && countryPrefix.trim().length > 0;
  const displayValue = shouldFormatDisplay ? formatVnPhoneDisplay(value) : value;

  const handleChange = (event: ChangeEvent<HTMLInputElement>): void => {
    const normalized = normalizePhoneDigits(event.target.value);
    const formatted = formatVnPhoneDisplay(normalized);
    onValueChange(normalized, formatted);
  };

  return (
    <Input
      ref={ref}
      id={id}
      name={name}
      type="tel"
      inputMode="tel"
      autoComplete="tel"
      value={displayValue}
      placeholder={placeholder}
      disabled={isDisabled}
      required={isRequired}
      hasError={hasError}
      aria-label={ariaLabel}
      aria-describedby={ariaDescribedBy}
      onChange={handleChange}
      onBlur={onBlur}
      leadingAddon={
        hasCountryPrefix ? (
          <span className="font-medium text-ink select-none dark:text-white">{countryPrefix}</span>
        ) : (
          <Icon name="phone" size={16} />
        )
      }
      className={cn('tabular-nums', hasCountryPrefix && 'pl-14', className)}
    />
  );
};
