import { cva, type VariantProps } from 'class-variance-authority';
import { type ComponentPropsWithRef, type JSX } from 'react';
import { cn } from '../../lib/cn';

export const textareaVariants = cva(
  'min-h-24 w-full rounded-control border border-field bg-surface px-3.5 py-2.5 text-sm text-ink transition placeholder:text-muted dark:placeholder:text-bodydark2 focus-visible:border-brand focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-brand disabled:cursor-not-allowed disabled:bg-whiter dark:disabled:bg-boxdark-2 dark:border-form-strokedark dark:bg-form-input dark:text-white',
  {
    variants: {
      hasError: {
        true: 'border-danger focus-visible:border-danger focus-visible:outline-danger dark:border-danger',
        false: '',
      },
      resize: {
        vertical: 'resize-y',
        none: 'resize-none',
      },
    },
    defaultVariants: {
      hasError: false,
      resize: 'vertical',
    },
  },
);

export interface ITextareaProps extends ComponentPropsWithRef<'textarea'>, VariantProps<typeof textareaVariants> {}

export const Textarea = ({
  hasError = false,
  resize,
  rows,
  'aria-invalid': ariaInvalid,
  className,
  ...restProps
}: ITextareaProps): JSX.Element => {
  const isInvalid = Boolean(hasError);

  return (
    <textarea
      rows={rows ?? 3}
      aria-invalid={isInvalid ? true : ariaInvalid}
      className={cn(textareaVariants({ hasError: isInvalid, resize }), className)}
      {...restProps}
    />
  );
};
