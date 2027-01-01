'use client';

import { AlertDialog as AlertDialogPrimitive } from 'radix-ui';
import { isValidElement, type JSX, type MouseEvent, type ReactNode, useEffect, useRef, useState } from 'react';
import { Button } from '../../atoms/button';
import { cn } from '../../lib/cn';

const DEFAULT_CONFIRM_LABEL = 'Xác nhận';
const DEFAULT_CANCEL_LABEL = 'Hủy';
const DEFAULT_PROCESSING_LABEL = 'Đang xử lý…';

export type ConfirmDialogTone = 'brand' | 'danger';

export interface IConfirmDialogProps {
  readonly isOpen?: boolean | undefined;
  readonly defaultOpen?: boolean | undefined;
  readonly onOpenChange?: ((isOpen: boolean) => void) | undefined;
  readonly trigger?: ReactNode | undefined;
  readonly title: ReactNode;
  readonly description?: ReactNode | undefined;
  readonly children?: ReactNode | undefined;
  readonly tone?: ConfirmDialogTone | undefined;
  readonly confirmLabel?: string | undefined;
  readonly cancelLabel?: string | undefined;
  readonly processingLabel?: string | undefined;
  readonly isConfirmDisabled?: boolean | undefined;
  readonly onConfirm: () => Promise<void> | void;
  readonly className?: string | undefined;
}

export const ConfirmDialog = ({
  isOpen,
  defaultOpen = false,
  onOpenChange,
  trigger,
  title,
  description,
  children,
  tone = 'brand',
  confirmLabel = DEFAULT_CONFIRM_LABEL,
  cancelLabel = DEFAULT_CANCEL_LABEL,
  processingLabel = DEFAULT_PROCESSING_LABEL,
  isConfirmDisabled = false,
  onConfirm,
  className,
}: IConfirmDialogProps): JSX.Element => {
  const isControlled = isOpen !== undefined;
  const [isUncontrolledOpen, setIsUncontrolledOpen] = useState(defaultOpen);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const isSubmittingRef = useRef(false);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const isDialogOpen = isControlled ? isOpen : isUncontrolledOpen;
  const hasTrigger = trigger !== undefined && trigger !== null && trigger !== false;
  const hasDescription = description !== undefined && description !== null && description !== false;
  const hasChildren = children !== undefined && children !== null && children !== false;
  const isDanger = tone === 'danger';

  const handleOpenChange = (nextOpen: boolean): void => {
    if (isSubmittingRef.current && !nextOpen) {
      return;
    }
    if (!isControlled) {
      setIsUncontrolledOpen(nextOpen);
    }
    onOpenChange?.(nextOpen);
  };

  const handleConfirm = async (event: MouseEvent<HTMLButtonElement>): Promise<void> => {
    // Prevent Radix AlertDialog.Action from closing immediately before async confirmation resolves.
    event.preventDefault();
    if (isSubmittingRef.current || isConfirmDisabled) {
      return;
    }

    isSubmittingRef.current = true;
    setIsSubmitting(true);

    try {
      await onConfirm();
      if (isMountedRef.current) {
        if (!isControlled) {
          setIsUncontrolledOpen(false);
        }
        onOpenChange?.(false);
      }
    } finally {
      isSubmittingRef.current = false;
      if (isMountedRef.current) {
        setIsSubmitting(false);
      }
    }
  };

  return (
    <AlertDialogPrimitive.Root open={isDialogOpen} onOpenChange={handleOpenChange}>
      {hasTrigger ? (
        isValidElement(trigger) ? (
          <AlertDialogPrimitive.Trigger asChild>{trigger}</AlertDialogPrimitive.Trigger>
        ) : (
          <AlertDialogPrimitive.Trigger
            type="button"
            className="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-control px-3 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
          >
            {trigger}
          </AlertDialogPrimitive.Trigger>
        )
      ) : null}

      <AlertDialogPrimitive.Portal>
        <AlertDialogPrimitive.Overlay
          data-slot="confirm-dialog-overlay"
          className="fixed inset-0 z-50 bg-navy-950/45 backdrop-blur-[3px] data-[state=closed]:animate-undim data-[state=open]:animate-dim"
        />

        <AlertDialogPrimitive.Content
          data-slot="confirm-dialog-content"
          {...(!hasDescription ? { 'aria-describedby': undefined } : {})}
          onEscapeKeyDown={(event) => {
            if (isSubmittingRef.current) {
              event.preventDefault();
            }
          }}
          className={cn(
            'fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-panel border border-ivory-line bg-surface text-ink shadow-mu-md outline-none data-[state=closed]:animate-sink data-[state=open]:animate-rise dark:border-strokedark dark:bg-boxdark dark:text-white',
            className,
          )}
        >
          <div className="space-y-2.5 px-6 pt-6 pb-5">
            <AlertDialogPrimitive.Title className="text-lg leading-snug font-semibold text-ink dark:text-white">
              {title}
            </AlertDialogPrimitive.Title>

            {hasDescription ? (
              <AlertDialogPrimitive.Description className="text-sm leading-relaxed text-ink-muted dark:text-bodydark">
                {description}
              </AlertDialogPrimitive.Description>
            ) : null}

            {hasChildren ? <div className="pt-1 text-sm text-ink dark:text-bodydark1">{children}</div> : null}
          </div>

          <div className="flex flex-wrap items-center justify-end gap-3 border-t border-ivory-line bg-ivory-card/60 px-6 py-4 dark:border-strokedark dark:bg-boxdark-2/40">
            <AlertDialogPrimitive.Cancel asChild>
              <Button variant="secondary" disabled={isSubmitting}>
                {cancelLabel}
              </Button>
            </AlertDialogPrimitive.Cancel>

            <AlertDialogPrimitive.Action asChild>
              <Button
                variant={isDanger ? 'danger' : 'primary'}
                isLoading={isSubmitting}
                disabled={isConfirmDisabled || isSubmitting}
                onClick={(event) => {
                  void handleConfirm(event);
                }}
              >
                {isSubmitting ? processingLabel : confirmLabel}
              </Button>
            </AlertDialogPrimitive.Action>
          </div>
        </AlertDialogPrimitive.Content>
      </AlertDialogPrimitive.Portal>
    </AlertDialogPrimitive.Root>
  );
};
