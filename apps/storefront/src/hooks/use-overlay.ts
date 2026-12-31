import { useCallback, useEffect, useRef, useState } from 'react';
import { lockPageScroll } from '../lib/dom/scroll-lock';
import { isMotionReduced } from './use-count-up';

const FOCUSABLE =
  'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex="0"]';

/** Tab stays in the modal overlay: after its last control comes the first. */
const keepFocusIn = (event: KeyboardEvent, dialog: HTMLElement | null): void => {
  if (!dialog) return;
  const controls = [...dialog.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
    (element) => element.closest('[hidden]') === null,
  );
  const first = controls[0];
  const last = controls.at(-1);
  if (!first || !last) {
    event.preventDefault();
    dialog.focus();
    return;
  }
  const active = document.activeElement;
  if (event.shiftKey) {
    if (
      !dialog.contains(active) ||
      active === first ||
      active === dialog ||
      (active instanceof HTMLElement && active.tabIndex === -1)
    ) {
      event.preventDefault();
      last.focus();
    }
  } else if (!dialog.contains(active) || active === last) {
    event.preventDefault();
    first.focus();
  }
};

/** What covers the whole screen: the page stands still behind it, and it leaves after `leaveMs`. */
export const useOverlay = <TContent>(leaveMs: number) => {
  const [content, setContent] = useState<TContent>();
  const [isClosing, setIsClosing] = useState(false);
  const dialog = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const isOpen = content !== undefined;

  const show = useCallback((next: TContent): void => {
    if (opener.current === null && document.activeElement instanceof HTMLElement) {
      opener.current = document.activeElement;
    }
    setIsClosing(false);
    setContent(() => next);
  }, []);
  const close = useCallback((): void => {
    setIsClosing(true);
  }, []);

  useEffect(() => {
    if (!isClosing) return undefined;
    const timer = setTimeout(
      () => {
        setContent(undefined);
        setIsClosing(false);
      },
      isMotionReduced() ? 0 : leaveMs,
    );
    return () => {
      clearTimeout(timer);
    };
  }, [isClosing, leaveMs]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const release = lockPageScroll({ keepsScrollbarGap: true });
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') close();
      if (event.key === 'Tab') keepFocusIn(event, dialog.current);
    };
    addEventListener('keydown', onKeyDown);
    return () => {
      release();
      removeEventListener('keydown', onKeyDown);
      const previous = opener.current;
      opener.current = null;
      if (previous?.isConnected) previous.focus();
    };
  }, [isOpen, close]);

  return { content, isClosing, show, close, dialog };
};
