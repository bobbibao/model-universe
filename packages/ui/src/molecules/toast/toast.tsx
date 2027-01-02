'use client';

import { cva, type VariantProps } from 'class-variance-authority';
import { Toast as ToastPrimitive } from 'radix-ui';
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ComponentPropsWithoutRef,
  type ComponentPropsWithRef,
  type JSX,
  type ReactNode,
} from 'react';
import { Icon, type IconName } from '../../atoms/icon';
import { cn } from '../../lib/cn';

export const TOAST_TONES = ['info', 'success', 'warning', 'danger'] as const;
export type ToastTone = (typeof TOAST_TONES)[number];

export const toastVariants = cva(
  'group pointer-events-auto relative flex w-full items-center gap-3 overflow-hidden rounded-card border bg-surface px-4 py-3 text-ink shadow-mu-md transition-all duration-150 ease-mu data-[state=closed]:animate-close data-[state=open]:animate-arrive data-[state=open]:[--from-x:6rem] data-[state=open]:[--from-y:0rem]',
  {
    variants: {
      tone: {
        info: 'border-ivory-line dark:border-strokedark',
        success: 'border-emerald-200/90 dark:border-emerald-800/60',
        warning: 'border-amber-200/90 dark:border-amber-800/60',
        danger: 'border-rose-200/90 dark:border-rose-800/60',
      },
    },
    defaultVariants: {
      tone: 'info',
    },
  },
);

const TOAST_TONE_ICON: Record<ToastTone, { readonly name: IconName; readonly className: string }> = {
  info: { name: 'info', className: 'text-muted dark:text-navy-300' },
  success: { name: 'check', className: 'text-success dark:text-brand-glow' },
  warning: { name: 'alert', className: 'text-warning dark:text-amber-400' },
  danger: { name: 'alert', className: 'text-danger dark:text-rose-400' },
};

export interface IToastAction {
  readonly label: string;
  readonly altText?: string | undefined;
  readonly onClick: () => void;
}

export interface IToastInput {
  readonly id?: string | undefined;
  readonly title?: ReactNode | undefined;
  readonly description?: ReactNode | undefined;
  readonly tone?: ToastTone | undefined;
  readonly durationMs?: number | undefined;
  readonly action?: IToastAction | undefined;
  readonly closeLabel?: string | undefined;
  /** Somebody closed it by hand; it did not just run out of time. */
  readonly onClose?: (() => void) | undefined;
}

export interface IToastMessage {
  readonly id: string;
  readonly title?: ReactNode | undefined;
  readonly description?: ReactNode | undefined;
  readonly tone: ToastTone;
  readonly durationMs: number;
  readonly action?: IToastAction | undefined;
  readonly closeLabel?: string | undefined;
  readonly onClose?: (() => void) | undefined;
}

export interface IToastContextValue {
  readonly toasts: readonly IToastMessage[];
  readonly notify: (input: IToastInput) => string;
  readonly dismiss: (id?: string) => void;
}

export type ToastViewportProps = ComponentPropsWithRef<typeof ToastPrimitive.Viewport>;

export interface IToastCardProps
  extends
    Omit<ComponentPropsWithRef<typeof ToastPrimitive.Root>, 'title' | 'children'>,
    VariantProps<typeof toastVariants> {
  readonly title?: ReactNode | undefined;
  readonly description?: ReactNode | undefined;
  readonly action?: IToastAction | undefined;
  readonly closeLabel?: string | undefined;
  readonly onDismiss?: (() => void) | undefined;
  /** Only by hand: the button or a swipe. */
  readonly onClose?: (() => void) | undefined;
}

export interface IToastProviderProps {
  readonly children: ReactNode;
  readonly maxVisible?: number | undefined;
  readonly defaultDurationMs?: number | undefined;
  readonly swipeDirection?: ComponentPropsWithoutRef<typeof ToastPrimitive.Provider>['swipeDirection'] | undefined;
  readonly viewportLabel?: string | undefined;
  readonly closeLabel?: string | undefined;
  readonly viewportClassName?: string | undefined;
}

const DEFAULT_MAX_VISIBLE = 3;
const DEFAULT_DURATION_MS = 4000;
const DEFAULT_CLOSE_LABEL = 'Đóng thông báo';

const ToastContext = createContext<IToastContextValue | undefined>(undefined);

export const ToastViewport = ({ className, ...restProps }: ToastViewportProps): JSX.Element => (
  <ToastPrimitive.Viewport
    className={cn(
      'pointer-events-none fixed top-4 right-4 left-4 z-50 flex max-h-screen flex-col gap-2 outline-none sm:top-6 sm:right-6 sm:left-auto sm:w-full sm:max-w-[360px]',
      className,
    )}
    {...restProps}
  />
);

export const ToastCard = ({
  tone = 'info',
  title,
  description,
  action,
  closeLabel = DEFAULT_CLOSE_LABEL,
  onDismiss,
  onClose,
  onOpenChange,
  className,
  ...restProps
}: IToastCardProps): JSX.Element => {
  const resolvedTone: ToastTone = tone ?? 'info';
  const iconConfig = TOAST_TONE_ICON[resolvedTone];
  const hasTitle = title !== undefined && title !== null && title !== false;
  const hasDescription = description !== undefined && description !== null && description !== false;

  return (
    <ToastPrimitive.Root
      onOpenChange={(isNextOpen) => {
        onOpenChange?.(isNextOpen);
        if (!isNextOpen) {
          onDismiss?.();
        }
      }}
      onSwipeEnd={onClose}
      className={cn(toastVariants({ tone: resolvedTone }), className)}
      {...restProps}
    >
      <span
        aria-hidden="true"
        className={cn('inline-flex h-5 w-5 shrink-0 items-center justify-center', iconConfig.className)}
      >
        <Icon name={iconConfig.name} size={18} />
      </span>

      <div className="min-w-0 flex-1">
        {hasTitle && (
          <ToastPrimitive.Title className="text-[0.8125rem] leading-snug font-semibold text-ink dark:text-white">
            {title}
          </ToastPrimitive.Title>
        )}
        {hasDescription && (
          <ToastPrimitive.Description className="text-xs leading-relaxed text-ink-muted dark:text-bodydark">
            {description}
          </ToastPrimitive.Description>
        )}
      </div>

      {action !== undefined && (
        <ToastPrimitive.Action asChild altText={action.altText ?? action.label}>
          <button
            type="button"
            onClick={action.onClick}
            className="inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-1 rounded-control px-2 text-xs font-semibold text-brand underline-offset-4 transition-colors hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand dark:text-brand-glow"
          >
            <span>{action.label}</span>
            <Icon name="chevron-right" size={14} />
          </button>
        </ToastPrimitive.Action>
      )}

      <ToastPrimitive.Close asChild>
        <button
          type="button"
          aria-label={closeLabel}
          onClick={onClose}
          className="inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-control text-muted transition-colors hover:bg-fill hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand dark:text-bodydark dark:hover:bg-meta-4 dark:hover:text-white"
        >
          <Icon name="close" size={16} />
        </button>
      </ToastPrimitive.Close>
    </ToastPrimitive.Root>
  );
};

export const ToastProvider = ({
  children,
  maxVisible = DEFAULT_MAX_VISIBLE,
  defaultDurationMs = DEFAULT_DURATION_MS,
  swipeDirection = 'right',
  viewportLabel,
  closeLabel = DEFAULT_CLOSE_LABEL,
  viewportClassName,
}: IToastProviderProps): JSX.Element => {
  const [toasts, setToasts] = useState<readonly IToastMessage[]>([]);
  const idCounterRef = useRef(0);
  const safeMaxVisible = Math.max(1, Math.trunc(maxVisible));

  const dismiss = useCallback((id?: string): void => {
    if (id === undefined) {
      setToasts([]);
      return;
    }
    setToasts((previous) => previous.filter((item) => item.id !== id));
  }, []);

  const notify = useCallback(
    (input: IToastInput): string => {
      idCounterRef.current += 1;
      const nextId = input.id ?? `mu-toast-${idCounterRef.current}`;
      const nextMessage: IToastMessage = {
        id: nextId,
        title: input.title,
        description: input.description,
        tone: input.tone ?? 'info',
        durationMs: input.durationMs ?? defaultDurationMs,
        action: input.action,
        closeLabel: input.closeLabel,
        onClose: input.onClose,
      };

      setToasts((previous) => {
        const withoutDuplicate = previous.filter((item) => item.id !== nextId);
        // The oldest one leaves when there are too many.
        const combined = [...withoutDuplicate, nextMessage];
        if (combined.length > safeMaxVisible) {
          return combined.slice(combined.length - safeMaxVisible);
        }
        return combined;
      });

      return nextId;
    },
    [defaultDurationMs, safeMaxVisible],
  );

  const contextValue = useMemo<IToastContextValue>(
    () => ({
      toasts,
      notify,
      dismiss,
    }),
    [dismiss, notify, toasts],
  );

  return (
    <ToastContext.Provider value={contextValue}>
      <ToastPrimitive.Provider duration={defaultDurationMs} swipeDirection={swipeDirection}>
        {children}
        {toasts.map((toast) => (
          <ToastCard
            key={toast.id}
            open={true}
            duration={toast.durationMs}
            tone={toast.tone}
            title={toast.title}
            description={toast.description}
            action={toast.action}
            closeLabel={toast.closeLabel ?? closeLabel}
            onClose={toast.onClose}
            onDismiss={() => {
              dismiss(toast.id);
            }}
          />
        ))}
        <ToastViewport label={viewportLabel} className={viewportClassName} />
      </ToastPrimitive.Provider>
    </ToastContext.Provider>
  );
};

export const useToast = (): IToastContextValue => {
  const context = useContext(ToastContext);
  if (context === undefined) {
    throw new Error('useToast must be used within a ToastProvider');
  }
  return context;
};
