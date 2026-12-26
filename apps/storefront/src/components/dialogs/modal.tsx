import { useTranslations } from 'next-intl';
import { type ReactNode, type RefObject, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { lockPageScroll } from '@/lib/dom/scroll-lock';

const FOCUSABLE =
  'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex="0"]';

/** Tab stays in the dialog: after its last control comes the first. */
const keepFocusIn = (event: KeyboardEvent, dialog: HTMLElement | null): void => {
  const controls = [...(dialog?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? [])].filter(
    (element) => element.getClientRects().length > 0,
  );
  const first = controls[0];
  const last = controls.at(-1);
  if (!first || !last) {
    event.preventDefault();
    dialog?.focus();
  } else if (event.shiftKey && (document.activeElement === first || document.activeElement === dialog)) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
};

export interface IModalProps {
  readonly title: ReactNode;
  readonly onClose: () => void;
  readonly children: ReactNode;
  readonly footer?: ReactNode;
  readonly size?: 'md' | 'lg';
  readonly returnFocusRef?: RefObject<HTMLElement | null>;
  /** `sheet`: from the foot of a phone, a card in the middle of a wider screen. */
  readonly variant?: 'dialog' | 'sheet';
}

/** A card over the page. It stands at the end of the document, so nothing sticky or moved can trap it. */
export const Modal = ({
  title,
  onClose,
  children,
  footer,
  size = 'md',
  returnFocusRef,
  variant = 'dialog',
}: IModalProps) => {
  const sheet = variant === 'sheet' ? ' is-sheet' : '';
  const t = useTranslations('common');
  const titleId = useId();
  const dialog = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    close.current = onClose;
  }, [onClose]);
  useEffect(() => {
    setIsMounted(true);
  }, []);
  // Before anybody sees the dialog, so that no key is lost.
  useLayoutEffect(() => {
    if (!isMounted) return;
    const before = returnFocusRef?.current ?? document.activeElement;
    const unlock = lockPageScroll();
    (dialog.current?.querySelector<HTMLElement>(FOCUSABLE) ?? dialog.current)?.focus();
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') close.current();
      if (event.key === 'Tab') keepFocusIn(event, dialog.current);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      unlock();
      if (before instanceof HTMLElement) before.focus();
    };
  }, [isMounted, returnFocusRef]);

  if (!isMounted) return null;
  return createPortal(
    <div
      className={`admin-modal-overlay${sheet} fixed inset-0 z-999999 flex items-center justify-center bg-black/60 px-4 py-6`}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        ref={dialog}
        tabIndex={-1}
        className={`admin-modal${sheet} flex max-h-[calc(100dvh-3rem)] w-full flex-col overflow-hidden rounded-md bg-white shadow-default dark:bg-boxdark ${
          size === 'lg' ? 'max-w-3xl' : 'max-w-lg'
        }`}
      >
        <div className="flex shrink-0 items-center justify-between border-b border-stroke px-6 py-4 dark:border-strokedark">
          <h3 id={titleId} className="text-lg font-semibold text-black dark:text-white">
            {title}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('close')}
            className="admin-modal-close text-2xl leading-none text-body hover:text-black dark:hover:text-white"
          >
            ×
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">{children}</div>
        {footer ? (
          <div className="flex shrink-0 justify-end gap-3 border-t border-stroke px-6 py-4 dark:border-strokedark">
            {footer}
          </div>
        ) : null}
      </div>
    </div>,
    document.body,
  );
};
