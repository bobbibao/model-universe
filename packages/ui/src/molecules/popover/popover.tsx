'use client';

import { Popover as PopoverPrimitive } from 'radix-ui';
import type { ReactNode } from 'react';
import { cn } from '../../lib/cn';

export interface IPopoverProps {
  /** What the panel is, for screen readers. */
  readonly label: string;
  /** The button it opens from and grows out of. */
  readonly trigger: ReactNode;
  readonly isOpen: boolean;
  readonly onOpenChange: (isOpen: boolean) => void;
  readonly align?: 'start' | 'center' | 'end' | undefined;
  readonly className?: string | undefined;
  readonly children: ReactNode;
}

/** A soft panel beside its button. It closes on Escape and on a click elsewhere, and gives the focus back. */
export const Popover = ({
  label,
  trigger,
  isOpen,
  onOpenChange,
  align = 'start',
  className,
  children,
}: IPopoverProps) => (
  <PopoverPrimitive.Root open={isOpen} onOpenChange={onOpenChange}>
    <PopoverPrimitive.Trigger asChild>{trigger}</PopoverPrimitive.Trigger>
    <PopoverPrimitive.Portal>
      <PopoverPrimitive.Content
        aria-label={label}
        align={align}
        sideOffset={10}
        collisionPadding={12}
        className={cn(
          'z-50 origin-(--radix-popover-content-transform-origin) overflow-hidden rounded-mist border border-mist-line bg-mist-card text-mist-ink shadow-mu-md outline-none data-[state=closed]:animate-close data-[state=open]:animate-open',
          className,
        )}
      >
        {children}
      </PopoverPrimitive.Content>
    </PopoverPrimitive.Portal>
  </PopoverPrimitive.Root>
);
