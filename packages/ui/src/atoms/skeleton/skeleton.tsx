import { cva, type VariantProps } from 'class-variance-authority';
import type { ComponentPropsWithRef } from 'react';
import { cn } from '../../lib/cn';

export const skeletonVariants = cva('block animate-promo-shimmer bg-[length:200%_100%]', {
  variants: {
    tone: {
      paper:
        'bg-[linear-gradient(90deg,#efede6_0%,#f7f6f1_50%,#efede6_100%)] dark:bg-[linear-gradient(90deg,#1f3a54_0%,#2b4c6b_50%,#1f3a54_100%)]',
      mist: 'bg-[linear-gradient(90deg,var(--color-mist-deep)_0%,var(--color-mist-bright)_50%,var(--color-mist-deep)_100%)]',
      night:
        'bg-[linear-gradient(90deg,var(--color-night-raised)_0%,var(--color-night-line)_50%,var(--color-night-raised)_100%)]',
    },
    shape: {
      rect: 'rounded-control',
      card: 'rounded-card',
      pill: 'rounded-full',
      circle: 'aspect-square rounded-full',
      text: 'h-4 w-full rounded-md',
    },
  },
  defaultVariants: {
    tone: 'paper',
    shape: 'rect',
  },
});

export interface ISkeletonProps
  extends Omit<ComponentPropsWithRef<'div'>, 'children'>, VariantProps<typeof skeletonVariants> {}

export const Skeleton = ({ shape = 'rect', tone = 'paper', className, ...rest }: ISkeletonProps) => (
  <div aria-hidden="true" className={cn(skeletonVariants({ shape, tone }), className)} {...rest} />
);
