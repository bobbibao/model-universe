import type { RefObject } from 'react';

/**
 * Once the errors are drawn, moves to the first of them: it may be far above the button that was pressed, or behind
 * another tab, which opens then.
 */
export const focusFirstError = (container: RefObject<HTMLElement | null>): void => {
  const activeBefore = document.activeElement;
  requestAnimationFrame(() => {
    if (document.activeElement !== activeBefore && document.activeElement !== document.body) return;
    const field = container.current?.querySelector<HTMLElement>('[aria-invalid="true"]');
    const error = field ?? container.current?.querySelector<HTMLElement>('[role="alert"]');
    const show = (): void => {
      error?.scrollIntoView({ block: 'center' });
      field?.focus({ preventScroll: true });
    };
    const panel = error?.closest('[role="tabpanel"][data-state="inactive"]');
    if (!panel) {
      show();
      return;
    }
    // A tab opens when it gets the focus.
    document.getElementById(panel.getAttribute('aria-labelledby') ?? '')?.focus();
    requestAnimationFrame(show);
  });
};
