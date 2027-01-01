import { cva, type VariantProps } from 'class-variance-authority';
import { Slot as SlotPrimitive } from 'radix-ui';
import { type ComponentPropsWithoutRef, type ComponentPropsWithRef, type JSX, type ReactNode } from 'react';
import { cn } from '../../lib/cn';

const ButtonSlot = SlotPrimitive.createSlot<HTMLButtonElement, ComponentPropsWithoutRef<'button'>>('Button');

export const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 rounded-control font-medium transition duration-150 ease-mu select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand active:enabled:translate-y-px active:enabled:scale-[0.985] disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-55 aria-disabled:pointer-events-none aria-disabled:opacity-55',
  {
    variants: {
      size: {
        sm: 'min-h-11 px-3.5 text-sm',
        md: 'min-h-11 px-5 text-sm',
        lg: 'min-h-12 px-6 text-base',
      },
      variant: {
        primary: 'bg-brand font-semibold text-brand-ink hover:bg-brand-deep',
        secondary:
          'border border-admin-line bg-surface text-ink hover:border-brand hover:bg-cream-soft dark:border-form-strokedark dark:bg-boxdark dark:text-white',
        navy: 'bg-navy-950 text-white hover:bg-navy-900',
        ghost: 'bg-transparent text-ink hover:bg-fill dark:text-bodydark1 dark:hover:bg-meta-4',
        danger: 'bg-danger text-white hover:opacity-90',
        /** The two of the admin site in mist blue: what leads, and what stands beside it. */
        ink: 'rounded-full bg-mist-ink text-mist hover:bg-mist-ink/85 focus-visible:outline-mist-ink',
        mist: 'rounded-full border border-mist-line bg-mist-card text-mist-ink hover:bg-mist-deep focus-visible:outline-mist-ink',
        link: 'min-h-11 bg-transparent px-1 text-brand underline-offset-4 hover:underline',
      },
      isFullWidth: {
        true: 'w-full',
        false: '',
      },
    },
    defaultVariants: {
      size: 'md',
      variant: 'primary',
      isFullWidth: false,
    },
  },
);

export interface IButtonProps extends ComponentPropsWithRef<'button'>, VariantProps<typeof buttonVariants> {
  readonly asChild?: boolean | undefined;
  readonly isLoading?: boolean | undefined;
  readonly leadingIcon?: ReactNode | undefined;
  readonly trailingIcon?: ReactNode | undefined;
}

export const Button = ({
  variant,
  size,
  isFullWidth = false,
  asChild: isAsChild = false,
  isLoading = false,
  leadingIcon,
  trailingIcon,
  disabled: isDisabled = false,
  type,
  className,
  children,
  ...restProps
}: IButtonProps): JSX.Element => {
  const isInteractionDisabled = isDisabled || isLoading;
  const classes = cn(buttonVariants({ variant, size, isFullWidth }), className);
  const leadingContent = isLoading ? (
    <span
      aria-hidden="true"
      data-slot="button-spinner"
      className="inline-block h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-solid border-current border-t-transparent"
    />
  ) : (
    leadingIcon
  );

  if (isAsChild) {
    return (
      <ButtonSlot
        type={type}
        aria-busy={isLoading ? true : undefined}
        aria-disabled={isInteractionDisabled ? true : undefined}
        className={classes}
        {...restProps}
      >
        {leadingContent}
        <SlotPrimitive.Slottable>{children}</SlotPrimitive.Slottable>
        {trailingIcon}
      </ButtonSlot>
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
      {leadingContent}
      {children}
      {trailingIcon}
    </button>
  );
};
