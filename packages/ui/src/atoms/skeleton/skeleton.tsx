import { cva, type VariantProps } from 'class-variance-authority';
import type { ComponentPropsWithRef } from 'react';
import { cn } from '../../lib/cn';

export const skeletonVariants = cva(
  'block animate-promo-shimmer bg-[linear-gradient(90deg,#efede6_0%,#f7f6f1_50%,#efede6_100%)] bg-[length:200%_100%] dark:bg-[linear-gradient(90deg,#1f3a54_0%,#2b4c6b_50%,#1f3a54_100%)]',
  {
    variants: {
      shape: {
        rect: 'rounded-control',
        card: 'rounded-card',
        pill: 'rounded-full',
        circle: 'aspect-square rounded-full',
        text: 'h-4 w-full rounded-md',
      },
    },
    defaultVariants: {
      shape: 'rect',
    },
  },
);

export interface ISkeletonProps
  extends Omit<ComponentPropsWithRef<'div'>, 'children'>, VariantProps<typeof skeletonVariants> {}

export const Skeleton = ({ shape = 'rect', className, ...rest }: ISkeletonProps) => (
  <div aria-hidden="true" className={cn(skeletonVariants({ shape }), className)} {...rest} />
);
