import { cva, type VariantProps } from 'class-variance-authority';
import { Slot as SlotPrimitive } from 'radix-ui';
import { type ComponentPropsWithoutRef, type ComponentPropsWithRef, type JSX } from 'react';
import { cn } from '../../lib/cn';

const IconButtonSlot = SlotPrimitive.createSlot<HTMLButtonElement, ComponentPropsWithoutRef<'button'>>('IconButton');

export const iconButtonVariants = cva(
  'inline-flex shrink-0 items-center justify-center transition duration-150 ease-mu select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand active:enabled:translate-y-px active:enabled:scale-[0.985] disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-55 aria-disabled:pointer-events-none aria-disabled:opacity-55',
  {
    variants: {
      variant: {
        ghost: 'bg-transparent text-ink hover:bg-fill dark:text-bodydark1 dark:hover:bg-meta-4',
        secondary:
          'border border-line-strong bg-surface text-ink hover:border-brand-deep hover:bg-fill/40 dark:border-form-strokedark dark:bg-boxdark dark:text-white',
        primary: 'bg-brand text-brand-ink hover:bg-brand-deep',
        navy: 'bg-navy-950 text-white hover:bg-navy-900',
        danger: 'bg-danger text-white hover:opacity-90',
      },
      size: {
        md: 'h-11 w-11 min-h-11 min-w-11',
        lg: 'h-12 w-12 min-h-12 min-w-12',
      },
      shape: {
        rounded: 'rounded-control',
        circle: 'rounded-full',
      },
    },
    defaultVariants: {
      variant: 'ghost',
      size: 'md',
      shape: 'rounded',
    },
  },
);

export interface IIconButtonProps
  extends Omit<ComponentPropsWithRef<'button'>, 'aria-label'>, VariantProps<typeof iconButtonVariants> {
  readonly 'aria-label': string;
  readonly asChild?: boolean | undefined;
  readonly isLoading?: boolean | undefined;
}

export const IconButton = ({
  variant,
  size,
  shape,
  asChild: isAsChild = false,
  isLoading = false,
  disabled: isDisabled = false,
  type,
  className,
  children,
  ...restProps
}: IIconButtonProps): JSX.Element => {
  const isInteractionDisabled = isDisabled || isLoading;
  const classes = cn(iconButtonVariants({ variant, size, shape }), className);
  const spinner = (
    <span
      aria-hidden="true"
      data-slot="icon-button-spinner"
      className="inline-block h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-solid border-current border-t-transparent"
    />
  );

  if (isAsChild) {
    return (
      <IconButtonSlot
        type={type}
        aria-busy={isLoading ? true : undefined}
        aria-disabled={isInteractionDisabled ? true : undefined}
        className={classes}
        {...restProps}
      >
        {children}
      </IconButtonSlot>
    );
  }

  return (
    <button
      type={type ?? 'button'}
      disabled={isInteractionDisabled}
      aria-busy={isLoading ? true : undefined}
      className={classes}
      {...restProps}
    >
      {isLoading ? spinner : children}
    </button>
  );
};
