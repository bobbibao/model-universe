import { cva, type VariantProps } from 'class-variance-authority';
import type { ComponentPropsWithRef } from 'react';
import { cn } from '../../lib/cn';

export const spinnerVariants = cva(
  'inline-block shrink-0 animate-spin rounded-full border-solid border-current border-t-transparent',
  {
    variants: {
      size: {
        sm: 'h-4 w-4 border-2',
        md: 'h-6 w-6 border-[3px]',
        lg: 'h-8 w-8 border-4',
      },
      tone: {
        brand: 'text-brand dark:text-brand-glow',
        current: 'text-current',
        white: 'text-white',
        muted: 'text-muted dark:text-bodydark2',
      },
    },
    defaultVariants: {
      size: 'md',
      tone: 'brand',
    },
  },
);

export interface ISpinnerProps
  extends Omit<ComponentPropsWithRef<'span'>, 'children'>, VariantProps<typeof spinnerVariants> {
  readonly label?: string | undefined;
  readonly isDecorative?: boolean | undefined;
}

export const Spinner = ({
  size = 'md',
  tone = 'brand',
  label,
  isDecorative = false,
  className,
  ...rest
}: ISpinnerProps) => {
  const hasLabel = typeof label === 'string' && label.trim().length > 0;

  if (isDecorative) {
    return <span aria-hidden="true" className={cn(spinnerVariants({ size, tone }), className)} {...rest} />;
  }

  return (
    <span
      role="status"
      aria-label={hasLabel ? label : undefined}
      className={cn(spinnerVariants({ size, tone }), className)}
      {...rest}
    >
      {hasLabel && <span className="sr-only">{label}</span>}
    </span>
  );
};
