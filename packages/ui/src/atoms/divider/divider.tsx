'use client';

import { cva, type VariantProps } from 'class-variance-authority';
import { Separator as SeparatorPrimitive } from 'radix-ui';
import type { ComponentPropsWithRef, ReactNode } from 'react';
import { cn } from '../../lib/cn';

export const dividerVariants = cva('shrink-0', {
  variants: {
    orientation: {
      horizontal: 'h-px w-full',
      vertical: 'h-full w-px self-stretch',
    },
    tone: {
      subtle: 'bg-line dark:bg-strokedark',
      strong: 'bg-line-strong dark:bg-form-strokedark',
      ivory: 'bg-ivory-line dark:bg-strokedark',
    },
  },
  defaultVariants: {
    orientation: 'horizontal',
    tone: 'subtle',
  },
});

export interface IDividerProps
  extends
    Omit<ComponentPropsWithRef<typeof SeparatorPrimitive.Root>, 'orientation' | 'decorative' | 'children'>,
    VariantProps<typeof dividerVariants> {
  readonly label?: ReactNode | undefined;
  readonly isDecorative?: boolean | undefined;
}

export const Divider = ({
  orientation = 'horizontal',
  tone = 'subtle',
  label,
  isDecorative = true,
  className,
  ...rest
}: IDividerProps) => {
  const resolvedOrientation = orientation ?? 'horizontal';
  const hasLabel = label !== undefined && label !== null && label !== false && label !== '';

  if (hasLabel && resolvedOrientation === 'horizontal') {
    return (
      <div
        role={isDecorative ? 'none' : 'separator'}
        aria-orientation={isDecorative ? undefined : 'horizontal'}
        className={cn('flex w-full items-center gap-3', className)}
        {...rest}
      >
        <SeparatorPrimitive.Root
          decorative
          orientation="horizontal"
          className={cn(dividerVariants({ orientation: 'horizontal', tone }), 'flex-1')}
        />
        <span className="shrink-0 text-xs font-medium text-muted dark:text-bodydark2">{label}</span>
        <SeparatorPrimitive.Root
          decorative
          orientation="horizontal"
          className={cn(dividerVariants({ orientation: 'horizontal', tone }), 'flex-1')}
        />
      </div>
    );
  }

  return (
    <SeparatorPrimitive.Root
      decorative={isDecorative}
      orientation={resolvedOrientation}
      className={cn(dividerVariants({ orientation: resolvedOrientation, tone }), className)}
      {...rest}
    />
  );
};
