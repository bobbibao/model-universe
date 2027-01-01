import { cva, type VariantProps } from 'class-variance-authority';
import { type ComponentPropsWithRef, type JSX, type ReactNode } from 'react';
import { cn } from '../../lib/cn';

export const inputVariants = cva(
  'min-h-11 w-full rounded-control border border-admin-line bg-surface px-3 py-2 text-sm text-ink transition placeholder:text-admin-muted dark:placeholder:text-bodydark2 focus-visible:border-brand focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-brand disabled:cursor-not-allowed disabled:bg-whiter dark:disabled:bg-boxdark-2 dark:border-form-strokedark dark:bg-form-input dark:text-white',
  {
    variants: {
      inputSize: {
        md: 'min-h-11 text-sm',
        lg: 'min-h-12 text-base',
      },
      hasError: {
        true: 'border-danger focus-visible:border-danger focus-visible:outline-danger dark:border-danger',
        false: '',
      },
    },
    defaultVariants: {
      inputSize: 'md',
      hasError: false,
    },
  },
);

export interface IInputProps extends ComponentPropsWithRef<'input'>, VariantProps<typeof inputVariants> {
  readonly leadingAddon?: ReactNode | undefined;
  readonly trailingAddon?: ReactNode | undefined;
}

export const Input = ({
  inputSize,
  hasError = false,
  leadingAddon,
  trailingAddon,
  type,
  inputMode,
  'aria-invalid': ariaInvalid,
  className,
  ...restProps
}: IInputProps): JSX.Element => {
  const isInvalid = Boolean(hasError);
  const hasLeadingAddon = leadingAddon !== undefined;
  const hasTrailingAddon = trailingAddon !== undefined;

  // Whole, non-negative numbers (VND amounts, quantities) get the mobile digit keypad unless the caller specified one.
  const stepText = String(restProps.step ?? '1');
  const isWholeNumber =
    type === 'number' &&
    stepText !== 'any' &&
    !stepText.includes('.') &&
    restProps.min !== '' &&
    Number(restProps.min ?? -1) >= 0;
  const resolvedInputMode = inputMode ?? (isWholeNumber ? 'numeric' : undefined);

  const inputElement = (
    <input
      type={type}
      inputMode={resolvedInputMode}
      aria-invalid={isInvalid ? true : ariaInvalid}
      className={cn(
        inputVariants({ inputSize, hasError: isInvalid }),
        hasLeadingAddon && 'pl-10',
        hasTrailingAddon && 'pr-10',
        className,
      )}
      {...restProps}
    />
  );

  if (!hasLeadingAddon && !hasTrailingAddon) {
    return inputElement;
  }

  return (
    <div className="relative flex w-full items-center">
      {hasLeadingAddon ? (
        <span
          data-slot="leading-addon"
          className="absolute inset-y-0 left-3 inline-flex items-center text-sm text-muted dark:text-bodydark"
        >
          {leadingAddon}
        </span>
      ) : null}
      {inputElement}
      {hasTrailingAddon ? (
        <span
          data-slot="trailing-addon"
          className="absolute inset-y-0 right-3 inline-flex items-center text-sm text-muted dark:text-bodydark"
        >
          {trailingAddon}
        </span>
      ) : null}
    </div>
  );
};
