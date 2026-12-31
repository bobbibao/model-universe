'use client';

import { cva, type VariantProps } from 'class-variance-authority';
import { Checkbox as CheckboxPrimitive } from 'radix-ui';
import { type JSX, type ReactNode, type Ref, useId } from 'react';
import { cn } from '../../lib/cn';

export const checkboxVariants = cva(
  'group relative inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-[5px] border border-navy-900 bg-surface text-brand-ink transition duration-150 ease-mu after:absolute after:-inset-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:cursor-not-allowed disabled:opacity-55 data-[state=checked]:border-brand data-[state=checked]:bg-brand data-[state=indeterminate]:border-brand data-[state=indeterminate]:bg-brand dark:border-form-strokedark dark:bg-form-input dark:data-[state=checked]:border-brand dark:data-[state=checked]:bg-brand dark:data-[state=indeterminate]:border-brand dark:data-[state=indeterminate]:bg-brand',
  {
    variants: {
      hasError: {
        true: 'border-danger focus-visible:outline-danger data-[state=checked]:border-danger data-[state=checked]:bg-danger data-[state=indeterminate]:border-danger data-[state=indeterminate]:bg-danger dark:border-danger',
        false: '',
      },
    },
    defaultVariants: {
      hasError: false,
    },
  },
);

export interface ICheckboxProps extends Omit<VariantProps<typeof checkboxVariants>, 'hasError'> {
  readonly checked?: boolean | 'indeterminate' | undefined;
  readonly defaultChecked?: boolean | 'indeterminate' | undefined;
  readonly onCheckedChange?: ((checked: boolean | 'indeterminate') => void) | undefined;
  readonly label?: ReactNode | undefined;
  readonly description?: ReactNode | undefined;
  readonly hasError?: boolean | undefined;
  readonly disabled?: boolean | undefined;
  readonly id?: string | undefined;
  readonly name?: string | undefined;
  readonly value?: string | undefined;
  readonly required?: boolean | undefined;
  readonly 'aria-label'?: string | undefined;
  readonly 'aria-describedby'?: string | undefined;
  readonly className?: string | undefined;
  readonly ref?: Ref<HTMLButtonElement> | undefined;
}

export const Checkbox = ({
  checked: checkedState,
  defaultChecked: defaultCheckedState,
  onCheckedChange,
  label,
  description,
  hasError = false,
  disabled: isDisabled = false,
  id,
  name,
  value,
  required: isRequired,
  'aria-label': ariaLabel,
  'aria-describedby': ariaDescribedBy,
  className,
  ref,
}: ICheckboxProps): JSX.Element => {
  const generatedId = useId();
  const checkboxId = id !== undefined && id !== '' ? id : generatedId;
  const hasLabel = label !== undefined;
  const hasDescription = description !== undefined;
  const hasLabelContent = hasLabel || hasDescription;
  const labelId = `${checkboxId}-label`;
  const descriptionId = `${checkboxId}-description`;

  const describedByParts = [ariaDescribedBy, hasDescription ? descriptionId : undefined].filter(
    (part): part is string => part !== undefined && part !== '',
  );
  const resolvedDescribedBy = describedByParts.length > 0 ? describedByParts.join(' ') : undefined;

  const checkboxControl = (
    <CheckboxPrimitive.Root
      ref={ref}
      id={checkboxId}
      checked={checkedState}
      defaultChecked={defaultCheckedState}
      onCheckedChange={onCheckedChange}
      disabled={isDisabled}
      name={name}
      value={value}
      required={isRequired}
      aria-label={ariaLabel}
      aria-labelledby={hasLabel && ariaLabel === undefined ? labelId : undefined}
      aria-describedby={resolvedDescribedBy}
      aria-invalid={hasError ? true : undefined}
      className={cn(checkboxVariants({ hasError }))}
    >
      <CheckboxPrimitive.Indicator className="flex items-center justify-center text-current">
        <svg
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          aria-hidden="true"
          data-slot="checkbox-check"
          className="hidden h-3.5 w-3.5 group-data-[state=checked]:block"
        >
          <path d="m3.5 8.5 3 3 6-6.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <svg
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          aria-hidden="true"
          data-slot="checkbox-indeterminate"
          className="hidden h-3.5 w-3.5 group-data-[state=indeterminate]:block"
        >
          <path d="M3.5 8h9" strokeLinecap="round" />
        </svg>
      </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  );

  if (!hasLabelContent) {
    return (
      <span className={cn('inline-flex min-h-11 min-w-11 items-center justify-center', className)}>
        {checkboxControl}
      </span>
    );
  }

  return (
    <label
      htmlFor={checkboxId}
      className={cn(
        'inline-flex min-h-11 cursor-pointer items-center gap-3 py-1.5 select-none',
        isDisabled && 'cursor-not-allowed opacity-60',
        className,
      )}
    >
      {checkboxControl}
      <span className="flex flex-col gap-0.5">
        {hasLabel ? (
          <span id={labelId} className="text-sm font-medium text-ink dark:text-white">
            {label}
          </span>
        ) : null}
        {hasDescription ? (
          <span id={descriptionId} className="text-xs text-muted dark:text-bodydark">
            {description}
          </span>
        ) : null}
      </span>
    </label>
  );
};
