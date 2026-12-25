'use client';

import { type MouseEvent, type ReactNode, useSyncExternalStore } from 'react';
import { cssTransition, toast, ToastContainer, type ToastContentProps } from 'react-toastify';

const MAX_VISIBLE = 3;
const DURATION_MS = 3000;
type ToastTone = 'success' | 'danger' | 'warning' | 'info' | 'plain';

export interface IToastAction {
  readonly label: string;
  readonly onClick: () => void;
}

export interface IToastInput {
  /** The same id again takes the place of the first. */
  readonly id?: string | undefined;
  readonly title?: ReactNode;
  readonly description?: ReactNode;
  readonly tone?: ToastTone | undefined;
  readonly durationMs?: number | undefined;
  readonly action?: IToastAction | undefined;
}

export interface IToasts {
  readonly notify: (input: IToastInput) => void;
  readonly dismiss: (id: string) => void;
}

const SmoothSlide = cssTransition({
  enter: 'mu-toast-enter',
  exit: 'mu-toast-exit',
  appendPosition: true,
  collapse: true,
  collapseDuration: 140,
});

const ICONS: Readonly<Record<string, { readonly tone: string; readonly shapes: ReactNode }>> = {
  success: {
    tone: 'success',
    shapes: (
      <>
        <circle cx="12" cy="12" r="9" />
        <polyline points="9 12 11.5 14.5 15.5 9.5" />
      </>
    ),
  },
  error: {
    tone: 'error',
    shapes: (
      <>
        <circle cx="12" cy="12" r="9" />
        <line x1="15" y1="9" x2="9" y2="15" />
        <line x1="9" y1="9" x2="15" y2="15" />
      </>
    ),
  },
  warning: {
    tone: 'warning',
    shapes: (
      <>
        <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" />
        <line x1="12" y1="9" x2="12" y2="13" />
        <line x1="12" y1="17" x2="12.01" y2="17" />
      </>
    ),
  },
};
const INFO = {
  tone: 'info',
  shapes: (
    <>
      <circle cx="12" cy="12" r="9" />
      <line x1="12" y1="16" x2="12" y2="12" />
      <line x1="12" y1="8" x2="12.01" y2="8" />
    </>
  ),
};
const LINE = {
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
} as const;

const StatusIcon = ({ type }: { readonly type: string }) => {
  const { tone, shapes } = ICONS[type] ?? INFO;
  return (
    <svg width="18" height="18" {...LINE} className={`mu-toast-status-icon is-${tone}`} aria-hidden="true">
      {shapes}
    </svg>
  );
};

const CloseButton = ({
  closeToast,
  label,
}: {
  readonly closeToast: (event: MouseEvent<HTMLElement>) => void;
  readonly label: string;
}) => (
  <button
    type="button"
    className="mu-toast-close"
    aria-label={label}
    onClick={(event) => {
      event.stopPropagation();
      closeToast(event);
    }}
  >
    <svg width="12" height="12" {...LINE}>
      <line x1="18" y1="6" x2="6" y2="18" />
      <line x1="6" y1="6" x2="18" y2="18" />
    </svg>
  </button>
);

interface IToastCardProps extends Pick<IToastInput, 'title' | 'description' | 'action'> {
  readonly closeToast: () => void;
}

/** With an action a tap anywhere on the card does what its button says; without one it is only a message. */
const ToastCard = ({ title, description, action, closeToast }: IToastCardProps) => {
  const run = (event: MouseEvent): void => {
    event.stopPropagation();
    closeToast();
    action?.onClick();
  };
  return (
    <div className={`mu-toast-wrapper${action ? ' is-navigable' : ''}`} onClick={action ? run : undefined}>
      <div className={`mu-toast-body-inner ${action ? 'has-action' : ''}`}>
        <div className="mu-toast-content">
          {title && description ? <div className="mu-toast-title">{title}</div> : null}
          <div className="mu-toast-message">{description ?? title}</div>
        </div>
        {action ? (
          <button type="button" className="mu-toast-action" onClick={run}>
            {action.label}
            <svg width="14" height="14" {...LINE} aria-hidden="true">
              <polyline points="9 18 15 12 9 6" />
            </svg>
          </button>
        ) : null}
      </div>
    </div>
  );
};

const shown: (string | number)[] = [];

const showIn = (tone: ToastTone) => {
  if (tone === 'plain') return toast;
  return tone === 'danger' ? toast.error : toast[tone];
};

const notify = ({ id, tone = 'info', durationMs, ...content }: IToastInput): void => {
  if (id !== undefined && toast.isActive(id)) toast.dismiss(id);
  while (shown.length >= MAX_VISIBLE) toast.dismiss(shown.shift());
  const show = showIn(tone);
  const shownId = show(({ closeToast }: ToastContentProps) => <ToastCard {...content} closeToast={closeToast} />, {
    ...(id !== undefined && { toastId: id }),
    ...(durationMs !== undefined && { autoClose: durationMs }),
    onClose: () => {
      const index = shown.indexOf(shownId);
      if (index >= 0) shown.splice(index, 1);
    },
  });
  shown.push(shownId);
};

const dismiss = (id: string): void => {
  toast.dismiss(id);
};

const TOASTS: IToasts = { notify, dismiss };

export const useToast = (): IToasts => TOASTS;

const subscribe = (): (() => void) => () => undefined;

/** Once at the end of the page, in the browser only. */
export const ToastHost = ({ closeLabel }: { readonly closeLabel: string }) => {
  const isInBrowser = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
  return isInBrowser ? (
    <ToastContainer
      position="top-right"
      transition={SmoothSlide}
      newestOnTop={false}
      autoClose={DURATION_MS}
      hideProgressBar={false}
      closeOnClick={false}
      pauseOnHover
      draggable
      draggablePercent={30}
      closeButton={({ closeToast }) => <CloseButton closeToast={closeToast} label={closeLabel} />}
      icon={({ type }) => <StatusIcon type={type} />}
    />
  ) : null;
};
