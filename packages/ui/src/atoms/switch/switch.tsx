'use client';

import { cva, type VariantProps } from 'class-variance-authority';
import { Switch as SwitchPrimitive } from 'radix-ui';
import { type JSX, type ReactNode, type Ref, useId } from 'react';
import { cn } from '../../lib/cn';

export const switchVariants = cva(
  'peer relative inline-flex shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent bg-navy-300/60 transition-colors duration-150 ease-mu after:absolute after:-inset-x-1 after:-inset-y-2.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:cursor-not-allowed disabled:opacity-55 data-[state=checked]:bg-brand dark:bg-form-strokedark dark:data-[state=checked]:bg-brand',
  {
    variants: {
      size: {
        sm: 'h-5 w-9',
        md: 'h-6 w-11',
      },
    },
    defaultVariants: {
      size: 'md',
    },
  },
);

const switchThumbVariants = cva(
  'pointer-events-none block rounded-full bg-white shadow-card transition-transform duration-150 ease-mu data-[state=unchecked]:translate-x-0',
  {
    variants: {
      size: {
        sm: 'h-4 w-4 data-[state=checked]:translate-x-4',
        md: 'h-5 w-5 data-[state=checked]:translate-x-5',
      },
    },
    defaultVariants: {
      size: 'md',
    },
  },
);

export interface ISwitchProps extends VariantProps<typeof switchVariants> {
  readonly checked?: boolean | undefined;
  readonly defaultChecked?: boolean | undefined;
  readonly onCheckedChange?: ((checked: boolean) => void) | undefined;
  readonly label?: ReactNode | undefined;
  readonly description?: ReactNode | undefined;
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

export const Switch = ({
  size,
  checked: isChecked,
  defaultChecked: isDefaultChecked,
  onCheckedChange,
  label,
  description,
  disabled: isDisabled = false,
  id,
  name,
  value,
  required: isRequired,
  'aria-label': ariaLabel,
  'aria-describedby': ariaDescribedBy,
  className,
  ref,
}: ISwitchProps): JSX.Element => {
  const generatedId = useId();
  const switchId = id !== undefined && id !== '' ? id : generatedId;
  const hasLabel = label !== undefined;
  const hasDescription = description !== undefined;
  const hasLabelContent = hasLabel || hasDescription;
  const labelId = `${switchId}-label`;
  const descriptionId = `${switchId}-description`;

  const describedByParts = [ariaDescribedBy, hasDescription ? descriptionId : undefined].filter(
    (part): part is string => part !== undefined && part !== '',
  );
  const resolvedDescribedBy = describedByParts.length > 0 ? describedByParts.join(' ') : undefined;

  const switchControl = (
    <SwitchPrimitive.Root
      ref={ref}
      id={switchId}
      checked={isChecked}
      defaultChecked={isDefaultChecked}
      onCheckedChange={onCheckedChange}
      disabled={isDisabled}
      name={name}
      value={value}
      required={isRequired}
      aria-label={ariaLabel}
      aria-labelledby={hasLabel && ariaLabel === undefined ? labelId : undefined}
      aria-describedby={resolvedDescribedBy}
      className={switchVariants({ size })}
    >
      <SwitchPrimitive.Thumb className={switchThumbVariants({ size })} />
    </SwitchPrimitive.Root>
  );

  if (!hasLabelContent) {
    return (
      <span className={cn('inline-flex min-h-11 min-w-11 items-center justify-center', className)}>
        {switchControl}
      </span>
    );
  }

  return (
    <label
      htmlFor={switchId}
      className={cn(
        'inline-flex min-h-11 cursor-pointer items-center gap-3 py-1.5 select-none',
        isDisabled && 'cursor-not-allowed opacity-60',
        className,
      )}
    >
      {switchControl}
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
