import { type RefObject, useCallback, useEffect, useRef } from 'react';

const isDisabledControl = (element: HTMLElement): boolean =>
  (element instanceof HTMLButtonElement ||
    element instanceof HTMLInputElement ||
    element instanceof HTMLSelectElement ||
    element instanceof HTMLTextAreaElement) &&
  element.disabled;

export const isLostFocus = (): boolean => {
  const active = document.activeElement;
  if (!active || active === document.body || active === document.documentElement) return true;
  if (!active.isConnected) return true;
  return active instanceof HTMLElement && isDisabledControl(active);
};

/** Runs after React commits and any portal/dialog cleanup settles. */
export const afterPaint = (fn: () => void): void => {
  requestAnimationFrame(() => {
    requestAnimationFrame(fn);
  });
};

/** Moves focus immediately to the main heading of `root` (or `root` itself when it has none). */
export const focusContainerHeading = (root: HTMLElement): HTMLElement => {
  const target = root.querySelector<HTMLElement>('h1, h2, h3') ?? root;
  if (!target.hasAttribute('tabindex')) target.tabIndex = -1;
  target.focus();
  return target;
};

/** Moves focus to the main heading of a section or step so keyboard users never fall back to the page body. */
export const focusHeading = (container: RefObject<HTMLElement | null>): void => {
  afterPaint(() => {
    const root = container.current;
    if (!root?.isConnected) return;
    focusContainerHeading(root);
  });
};

/** After a local state change that removes or disables the active button, rescues focus back to its section. */
export const focusWhenLost = (container: RefObject<HTMLElement | null>): void => {
  afterPaint(() => {
    const root = container.current;
    if (!root?.isConnected) return;
    if (isLostFocus()) focusContainerHeading(root);
  });
};

/**
 * Arms a focus rescue that runs after a revalidated state (`watch`) actually commits to the DOM.
 * Needed because React Router's `revalidate()` resolves before the updated loader data renders.
 */
export const useRescueFocus = (container: RefObject<HTMLElement | null>, watch: unknown): (() => void) => {
  const isArmed = useRef(false);

  useEffect(() => {
    if (!isArmed.current) return;
    isArmed.current = false;
    afterPaint(() => {
      const root = container.current;
      if (!root?.isConnected) return;
      if (isLostFocus()) focusContainerHeading(root);
    });
  }, [container, watch]);

  return useCallback((): void => {
    isArmed.current = true;
  }, []);
};

/** Returns focus to the element that opened a dialog when it closes, or to its section heading if that element is gone. */
export const useReturnFocus = (isOpen: boolean, fallback?: RefObject<HTMLElement | null>): void => {
  const opener = useRef<HTMLElement | null>(null);
  const wasOpen = useRef(false);

  // Capture the opener once on the open transition before any child dialog effect moves focus inside the dialog.
  if (isOpen && !wasOpen.current && typeof document !== 'undefined') {
    opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    wasOpen.current = true;
  }

  useEffect(() => {
    if (!isOpen && wasOpen.current) {
      wasOpen.current = false;
      const target = opener.current;
      opener.current = null;
      afterPaint(() => {
        if (target && target.isConnected && !isDisabledControl(target)) {
          target.focus();
          return;
        }
        if (fallback) focusHeading(fallback);
      });
    }
  }, [isOpen, fallback]);
};
