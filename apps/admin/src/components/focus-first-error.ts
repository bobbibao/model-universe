import type { RefObject } from 'react';

/** Once the errors are drawn, moves to the first of them: it may be far above the button that was pressed. */
export const focusFirstError = (container: RefObject<HTMLElement | null>): void => {
  requestAnimationFrame(() => {
    const field = container.current?.querySelector<HTMLElement>('[aria-invalid="true"]');
    const error = field ?? container.current?.querySelector<HTMLElement>('[role="alert"]');
    error?.scrollIntoView({ block: 'center' });
    field?.focus({ preventScroll: true });
  });
};
