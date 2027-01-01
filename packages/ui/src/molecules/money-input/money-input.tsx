'use client';

import {
  type ChangeEvent,
  type ClipboardEvent,
  type FocusEvent,
  type FocusEventHandler,
  type JSX,
  type Ref,
} from 'react';
import { Button } from '../../atoms/button';
import { Input } from '../../atoms/input';
import { cn } from '../../lib/cn';
import { normalizeWholeVnd, parsePastedVnd, parseVndInput, type UiLocale } from '../../lib/format-vnd';

const DEFAULT_CURRENCY_SYMBOL = '₫';

const formatWholeVndDigits = (amountVnd: number, locale: UiLocale): string =>
  new Intl.NumberFormat(locale === 'en' ? 'en-GB' : 'vi-VN', {
    maximumFractionDigits: 0,
  }).format(amountVnd);

const wholeVndOr = (amountVnd: number | undefined, fallbackVnd: number): number =>
  (amountVnd !== undefined ? normalizeWholeVnd(amountVnd) : null) ?? fallbackVnd;

const clampVnd = (wholeVnd: number, minVnd: number, maxVnd: number): number =>
  Math.min(maxVnd, Math.max(minVnd, wholeVnd));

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
  const lowestVnd = Math.max(0, wholeVndOr(minVnd, 0));
  const highestVnd = Math.max(lowestVnd, wholeVndOr(maxVnd, Number.MAX_SAFE_INTEGER));

  // An amount that is not a number leaves the field empty: 0 would be an amount nobody entered.
  const wholeValueVnd = valueVnd === null ? null : normalizeWholeVnd(valueVnd);
  const displayValue = wholeValueVnd === null ? '' : formatWholeVndDigits(wholeValueVnd, locale);

  const handleChange = (event: ChangeEvent<HTMLInputElement>): void => {
    const parsedVnd = parseVndInput(event.target.value);
    onValueVndChange(parsedVnd === null ? null : Math.min(highestVnd, parsedVnd));
  };

  const handlePaste = (event: ClipboardEvent<HTMLInputElement>): void => {
    const pasted = event.clipboardData.getData('text');
    const pastedVnd = parsePastedVnd(pasted);
    // A few more digits for what stands there already go in as if they were typed.
    if (pastedVnd === parseVndInput(pasted)) return;
    event.preventDefault();
    onValueVndChange(pastedVnd === null ? null : Math.min(highestVnd, pastedVnd));
  };

  const handleBlur = (event: FocusEvent<HTMLInputElement>): void => {
    if (wholeValueVnd !== null) {
      const clampedVnd = clampVnd(wholeValueVnd, lowestVnd, highestVnd);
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
        onPaste={handlePaste}
        onBlur={handleBlur}
        trailingAddon={<span className="font-medium text-muted select-none dark:text-bodydark">{currencySymbol}</span>}
        className={cn('tabular-nums', inputClassName)}
      />
      {hasQuickAmounts ? (
        <div className="flex flex-wrap gap-2">
          {quickAmountsVnd.map((rawAmountVnd) => {
            const amountVnd = normalizeWholeVnd(rawAmountVnd);
            if (amountVnd === null) {
              return null;
            }
            const isOutOfRange = amountVnd < lowestVnd || amountVnd > highestVnd;
            const isSelected = wholeValueVnd === amountVnd;

            return (
              <Button
                key={amountVnd}
                type="button"
                variant="secondary"
                size="sm"
                disabled={isDisabled || isOutOfRange}
                aria-pressed={isSelected}
                onClick={() => {
                  onValueVndChange(amountVnd);
                }}
                className={cn(
                  'rounded-full px-3.5 text-xs tabular-nums',
                  isSelected &&
                    'border-brand bg-brand-soft text-brand-deep hover:bg-brand-soft dark:border-brand-glow dark:bg-brand/20 dark:text-brand-glow',
                )}
              >
                {formatWholeVndDigits(amountVnd, locale)} {currencySymbol}
              </Button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
};
