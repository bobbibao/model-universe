'use client';

import { cva, type VariantProps } from 'class-variance-authority';
import { Select as SelectPrimitive } from 'radix-ui';
import { type JSX, memo, type Ref } from 'react';
import { cn } from '../../lib/cn';

export const selectTriggerVariants = cva(
  'inline-flex min-h-11 w-full items-center justify-between gap-2 rounded-control border border-admin-line bg-surface px-3 py-2 text-left text-sm text-ink transition focus-visible:border-brand focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-brand disabled:cursor-not-allowed disabled:bg-whiter dark:disabled:bg-boxdark-2 disabled:opacity-60 data-[placeholder]:text-admin-muted dark:data-[placeholder]:text-bodydark dark:border-form-strokedark dark:bg-form-input dark:text-white',
  {
    variants: {
      selectSize: {
        md: 'min-h-11 text-sm',
        lg: 'min-h-12 text-base',
      },
      hasError: {
        true: 'border-danger focus-visible:border-danger focus-visible:outline-danger dark:border-danger',
        false: '',
      },
    },
    defaultVariants: {
      selectSize: 'md',
      hasError: false,
    },
  },
);

export interface ISelectOption {
  readonly value: string;
  readonly label: string;
  readonly isDisabled?: boolean | undefined;
}

export interface ISelectOptionGroup {
  readonly label: string;
  readonly options: readonly ISelectOption[];
}

export interface ISelectProps extends Omit<VariantProps<typeof selectTriggerVariants>, 'hasError'> {
  readonly options?: readonly ISelectOption[] | undefined;
  readonly groups?: readonly ISelectOptionGroup[] | undefined;
  readonly value?: string | undefined;
  readonly defaultValue?: string | undefined;
  readonly onValueChange?: ((value: string) => void) | undefined;
  readonly placeholder?: string | undefined;
  readonly disabled?: boolean | undefined;
  readonly required?: boolean | undefined;
  readonly name?: string | undefined;
  readonly id?: string | undefined;
  readonly hasError?: boolean | undefined;
  readonly 'aria-label'?: string | undefined;
  readonly 'aria-describedby'?: string | undefined;
  readonly className?: string | undefined;
  readonly contentClassName?: string | undefined;
  readonly ref?: Ref<HTMLButtonElement> | undefined;
}

const isSameList = (before: readonly ISelectOption[], now: readonly ISelectOption[]): boolean =>
  before === now ||
  (before.length === now.length &&
    before.every((option, index) => {
      const other = now[index];
      return option.value === other?.value && option.label === other.label && option.isDisabled === other.isDisabled;
    }));

/**
 * The lines of the list, which are there while it is closed too, so that the button can show one of them. A form draws
 * itself again on every key pressed, often with a list made anew; hundreds of equal lines then stay as they are.
 */
const SelectOptions = memo(
  ({ options }: { readonly options: readonly ISelectOption[] }) =>
    options
      .filter((option) => option.value !== '')
      .map((option) => (
        <SelectPrimitive.Item
          key={option.value}
          value={option.value}
          disabled={option.isDisabled}
          className="relative flex min-h-11 w-full cursor-pointer items-center justify-between gap-2 rounded-control px-3 py-2 text-sm text-ink outline-none select-none data-[disabled]:pointer-events-none data-[disabled]:opacity-50 data-[highlighted]:bg-fill data-[state=checked]:font-medium dark:text-white dark:data-[highlighted]:bg-meta-4"
        >
          <SelectPrimitive.ItemText>{option.label}</SelectPrimitive.ItemText>
          <SelectPrimitive.ItemIndicator className="inline-flex shrink-0 items-center text-brand">
            <svg
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              aria-hidden="true"
              className="h-4 w-4"
            >
              <path d="m3.5 8.5 3 3 6-6.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </SelectPrimitive.ItemIndicator>
        </SelectPrimitive.Item>
      )),
  (before, now) => isSameList(before.options, now.options),
);
SelectOptions.displayName = 'SelectOptions';

export const Select = ({
  options,
  groups,
  value,
  defaultValue,
  onValueChange,
  placeholder,
  disabled: isDisabled = false,
  required: isRequired,
  name,
  id,
  hasError = false,
  selectSize,
  'aria-label': ariaLabel,
  'aria-describedby': ariaDescribedBy,
  className,
  contentClassName,
  ref,
}: ISelectProps): JSX.Element => {
  const emptyOption = options?.find((option) => option.value === '');
  const resolvedPlaceholder = placeholder ?? emptyOption?.label;
  const normalizedDefaultValue = defaultValue !== '' ? defaultValue : undefined;

  return (
    <SelectPrimitive.Root
      value={value}
      defaultValue={normalizedDefaultValue}
      onValueChange={onValueChange}
      disabled={isDisabled}
      required={isRequired}
      name={name}
    >
      <SelectPrimitive.Trigger
        ref={ref}
        id={id}
        aria-label={ariaLabel}
        aria-describedby={ariaDescribedBy}
        aria-invalid={hasError ? true : undefined}
        className={cn(selectTriggerVariants({ selectSize, hasError }), className)}
      >
        <span className="truncate">
          <SelectPrimitive.Value placeholder={resolvedPlaceholder} />
        </span>
        <SelectPrimitive.Icon className="inline-flex shrink-0 text-brand dark:text-brand-glow">
          <svg
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            aria-hidden="true"
            className="h-3.5 w-3.5"
          >
            <path d="m4 6 4 4 4-4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </SelectPrimitive.Icon>
      </SelectPrimitive.Trigger>
      <SelectPrimitive.Portal>
        <SelectPrimitive.Content
          position="popper"
          sideOffset={4}
          className={cn(
            'z-50 max-h-80 min-w-[var(--radix-select-trigger-width)] origin-(--radix-select-content-transform-origin) overflow-hidden rounded-card border border-admin-line bg-surface text-ink shadow-mu-md data-[state=closed]:animate-close data-[state=open]:animate-open dark:border-form-strokedark dark:bg-boxdark dark:text-white',
            contentClassName,
          )}
        >
          <SelectPrimitive.Viewport className="p-1.5">
            {options !== undefined ? <SelectOptions options={options} /> : null}
            {groups?.map((group) => (
              <SelectPrimitive.Group key={group.label}>
                <SelectPrimitive.Label className="px-3 py-1.5 text-xs font-semibold tracking-wide text-muted uppercase dark:text-bodydark">
                  {group.label}
                </SelectPrimitive.Label>
                <SelectOptions options={group.options} />
              </SelectPrimitive.Group>
            ))}
          </SelectPrimitive.Viewport>
        </SelectPrimitive.Content>
      </SelectPrimitive.Portal>
    </SelectPrimitive.Root>
  );
};
