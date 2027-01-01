'use client';

import { cva, type VariantProps } from 'class-variance-authority';
import { Dialog as DialogPrimitive } from 'radix-ui';
import { isValidElement, type JSX, type ReactNode } from 'react';
import { Icon } from '../../atoms/icon';
import { IconButton } from '../../atoms/icon-button';
import { cn } from '../../lib/cn';

const DEFAULT_CLOSE_LABEL = 'Đóng';

export const modalContentVariants = cva(
  'fixed z-50 flex max-h-[calc(100dvh-2rem)] w-full flex-col overflow-hidden border border-ivory-line bg-surface text-ink shadow-mu-md outline-none data-[state=closed]:animate-sink data-[state=open]:animate-rise dark:border-strokedark dark:bg-boxdark dark:text-white',
  {
    variants: {
      size: {
        sm: 'sm:max-w-sm',
        md: 'sm:max-w-lg',
        lg: 'sm:max-w-2xl',
        xl: 'sm:max-w-4xl',
      },
      variant: {
        dialog: 'top-1/2 left-1/2 w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 rounded-panel',
        sheet:
          'inset-x-0 bottom-0 max-h-[90dvh] rounded-t-panel rounded-b-none sm:inset-auto sm:top-1/2 sm:left-1/2 sm:w-[calc(100%-2rem)] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-panel',
      },
    },
    defaultVariants: {
      size: 'md',
      variant: 'dialog',
    },
  },
);

export interface IModalProps extends VariantProps<typeof modalContentVariants> {
  readonly isOpen?: boolean | undefined;
  readonly defaultOpen?: boolean | undefined;
  readonly onOpenChange?: ((isOpen: boolean) => void) | undefined;
  readonly trigger?: ReactNode | undefined;
  readonly title: ReactNode;
  readonly description?: ReactNode | undefined;
  readonly children: ReactNode;
  readonly footer?: ReactNode | undefined;
  readonly closeLabel?: string | undefined;
  readonly shouldCloseOnOverlayClick?: boolean | undefined;
  readonly className?: string | undefined;
  readonly bodyClassName?: string | undefined;
}

export const Modal = ({
  isOpen,
  defaultOpen,
  onOpenChange,
  trigger,
  title,
  description,
  children,
  footer,
  size = 'md',
  variant = 'dialog',
  closeLabel = DEFAULT_CLOSE_LABEL,
  shouldCloseOnOverlayClick = true,
  className,
  bodyClassName,
}: IModalProps): JSX.Element => {
  const hasTrigger = trigger !== undefined && trigger !== null && trigger !== false;
  const hasDescription = description !== undefined && description !== null && description !== false;
  const hasFooter = footer !== undefined && footer !== null && footer !== false;
  const isSheet = variant === 'sheet';

  return (
    <DialogPrimitive.Root
      {...(isOpen !== undefined ? { open: isOpen } : {})}
      {...(defaultOpen !== undefined ? { defaultOpen } : {})}
      {...(onOpenChange !== undefined ? { onOpenChange } : {})}
    >
      {hasTrigger ? (
        isValidElement(trigger) ? (
          <DialogPrimitive.Trigger asChild>{trigger}</DialogPrimitive.Trigger>
        ) : (
          <DialogPrimitive.Trigger
            type="button"
            className="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-control px-3 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
          >
            {trigger}
          </DialogPrimitive.Trigger>
        )
      ) : null}

      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay
          data-slot="modal-overlay"
          className="fixed inset-0 z-50 bg-navy-950/45 backdrop-blur-[3px] data-[state=closed]:animate-undim data-[state=open]:animate-dim"
        />

        <DialogPrimitive.Content
          data-slot="modal-content"
          {...(!hasDescription ? { 'aria-describedby': undefined } : {})}
          onPointerDownOutside={(event) => {
            if (!shouldCloseOnOverlayClick) {
              event.preventDefault();
            }
          }}
          onInteractOutside={(event) => {
            if (!shouldCloseOnOverlayClick) {
              event.preventDefault();
            }
          }}
          className={cn(modalContentVariants({ size, variant }), className)}
        >
          {isSheet ? (
            <div aria-hidden="true" className="flex justify-center pt-2.5 sm:hidden">
              <span className="h-1 w-10 rounded-full bg-line-strong dark:bg-form-strokedark" />
            </div>
          ) : null}

          <div className="flex shrink-0 items-start justify-between gap-4 border-b border-ivory-line px-6 py-4 dark:border-strokedark">
            <div className="min-w-0 flex-1 pt-1">
              <DialogPrimitive.Title className="text-lg leading-snug font-semibold text-ink dark:text-white">
                {title}
              </DialogPrimitive.Title>
              {hasDescription ? (
                <DialogPrimitive.Description className="mt-1 text-sm text-ink-muted dark:text-bodydark">
                  {description}
                </DialogPrimitive.Description>
              ) : null}
            </div>

            <DialogPrimitive.Close asChild>
              <IconButton
                aria-label={closeLabel}
                variant="ghost"
                size="md"
                className="-mr-2 h-11 w-11 shrink-0 text-ink-muted hover:text-ink dark:text-bodydark dark:hover:text-white"
              >
                <Icon name="close" size={18} />
              </IconButton>
            </DialogPrimitive.Close>
          </div>

          <div data-slot="modal-body" className={cn('min-h-0 flex-1 overflow-y-auto px-6 py-5', bodyClassName)}>
            {children}
          </div>

          {hasFooter ? (
            <div
              data-slot="modal-footer"
              className="flex shrink-0 flex-wrap items-center justify-end gap-3 border-t border-ivory-line bg-ivory-card/60 px-6 py-4 dark:border-strokedark dark:bg-boxdark-2/40"
            >
              {footer}
            </div>
          ) : null}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
};
