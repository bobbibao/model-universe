'use client';

import { type ChangeEvent, type FocusEvent, type FocusEventHandler, type JSX, type Ref } from 'react';
import { Button } from '../../atoms/button';
import { Input } from '../../atoms/input';
import { cn } from '../../lib/cn';
import { normalizeWholeVnd, parseVndInput, type UiLocale } from '../../lib/format-vnd';

const DEFAULT_CURRENCY_SYMBOL = '₫';

const formatWholeVndDigits = (amountVnd: number, locale: UiLocale): string =>
  new Intl.NumberFormat(locale === 'en' ? 'en-GB' : 'vi-VN', {
    maximumFractionDigits: 0,
  }).format(normalizeWholeVnd(amountVnd));

const clampWholeVnd = (amountVnd: number, minVnd: number, maxVnd?: number): number => {
  const wholeVnd = normalizeWholeVnd(amountVnd);
  const atLeastMin = Math.max(minVnd, wholeVnd);
  return maxVnd !== undefined ? Math.min(maxVnd, atLeastMin) : atLeastMin;
};

export interface IMoneyInputProps {
  readonly valueVnd: number | null;
  readonly onValueVndChange: (nextVnd: number | null) => void;
  readonly locale?: UiLocale | undefined;
  readonly minVnd?: number | undefined;
  readonly maxVnd?: number | undefined;
  readonly quickAmountsVnd?: readonly number[] | undefined;
  readonly currencySymbol?: string | undefined;
  readonly hasError?: boolean | undefined;
  readonly placeholder?: string | undefined;
  readonly disabled?: boolean | undefined;
  readonly id?: string | undefined;
  readonly name?: string | undefined;
  readonly 'aria-label'?: string | undefined;
  readonly 'aria-describedby'?: string | undefined;
  readonly className?: string | undefined;
  readonly inputClassName?: string | undefined;
  readonly ref?: Ref<HTMLInputElement> | undefined;
  readonly onBlur?: FocusEventHandler<HTMLInputElement> | undefined;
}

export const MoneyInput = ({
  valueVnd,
  onValueVndChange,
  locale = 'vi',
  minVnd = 0,
  maxVnd,
  quickAmountsVnd,
  currencySymbol = DEFAULT_CURRENCY_SYMBOL,
  hasError = false,
  placeholder = '0',
  disabled: isDisabled = false,
  id,
  name,
  'aria-label': ariaLabel,
  'aria-describedby': ariaDescribedBy,
  className,
  inputClassName,
  ref,
  onBlur,
}: IMoneyInputProps): JSX.Element => {
  const normalizedMinVnd = Math.max(0, normalizeWholeVnd(minVnd));
  const normalizedMaxVnd =
    maxVnd !== undefined && Number.isFinite(maxVnd) ? Math.max(normalizedMinVnd, normalizeWholeVnd(maxVnd)) : undefined;

  const displayValue = valueVnd === null ? '' : formatWholeVndDigits(valueVnd, locale);

  const handleChange = (event: ChangeEvent<HTMLInputElement>): void => {
    const parsedVnd = parseVndInput(event.target.value);
    if (parsedVnd === null) {
      onValueVndChange(null);
      return;
    }
    const wholeVnd = normalizeWholeVnd(parsedVnd);
    const boundedVnd = normalizedMaxVnd !== undefined ? Math.min(normalizedMaxVnd, wholeVnd) : wholeVnd;
    onValueVndChange(boundedVnd);
  };

  const handleBlur = (event: FocusEvent<HTMLInputElement>): void => {
    if (valueVnd !== null) {
      const clampedVnd = clampWholeVnd(valueVnd, normalizedMinVnd, normalizedMaxVnd);
      if (clampedVnd !== valueVnd) {
        onValueVndChange(clampedVnd);
      }
    }
    onBlur?.(event);
  };

  const hasQuickAmounts = quickAmountsVnd !== undefined && quickAmountsVnd.length > 0;

  return (
    <div className={cn('flex w-full flex-col gap-2', className)}>
      <Input
        ref={ref}
        id={id}
        name={name}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        value={displayValue}
        placeholder={placeholder}
        disabled={isDisabled}
        hasError={hasError}
        aria-label={ariaLabel}
        aria-describedby={ariaDescribedBy}
        onChange={handleChange}
        onBlur={handleBlur}
        trailingAddon={<span className="font-medium text-muted select-none dark:text-bodydark">{currencySymbol}</span>}
        className={cn('tabular-nums', inputClassName)}
      />
      {hasQuickAmounts ? (
        <div className="flex flex-wrap gap-2">
          {quickAmountsVnd.map((rawAmountVnd) => {
            const normalizedAmountVnd = normalizeWholeVnd(rawAmountVnd);
            const isOutOfRange =
              normalizedAmountVnd < normalizedMinVnd ||
              (normalizedMaxVnd !== undefined && normalizedAmountVnd > normalizedMaxVnd);
            const isSelected = valueVnd !== null && normalizeWholeVnd(valueVnd) === normalizedAmountVnd;

            return (
              <Button
                key={normalizedAmountVnd}
                type="button"
                variant="secondary"
                size="sm"
                disabled={isDisabled || isOutOfRange}
                aria-pressed={isSelected}
                onClick={() => {
                  onValueVndChange(clampWholeVnd(normalizedAmountVnd, normalizedMinVnd, normalizedMaxVnd));
                }}
                className={cn(
                  'rounded-full px-3.5 text-xs tabular-nums',
                  isSelected &&
                    'border-brand bg-brand-soft text-brand-deep hover:bg-brand-soft dark:border-brand-glow dark:bg-brand/20 dark:text-brand-glow',
                )}
              >
                {formatWholeVndDigits(normalizedAmountVnd, locale)} {currencySymbol}
              </Button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
};
