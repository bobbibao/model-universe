import { Button } from '@mu/ui';
import { type ReactNode, useEffect, useRef } from 'react';
import { afterPaint, focusContainerHeading, focusWhenLost, isLostFocus } from '../../lib/focus/focus-management';
import { Alert } from './alert';

const CONTAINER_SELECTOR = 'section, [role="dialog"], main, [data-slot="form-page"]';

interface IPendingRetry {
  rescuedHeading: HTMLElement | null;
  isCancelled: boolean;
  cleanupBlur: (() => void) | null;
}

const pendingRetries = new WeakMap<HTMLElement, IPendingRetry>();

const findContainer = (element: HTMLElement): HTMLElement | null => {
  let current: HTMLElement | null = element.parentElement;
  while (current) {
    if (current.matches(CONTAINER_SELECTOR) && current.querySelector('h1, h2, h3')) return current;
    current = current.parentElement;
  }
  return element.closest<HTMLElement>(CONTAINER_SELECTOR) ?? element.parentElement;
};

const clearPending = (container: HTMLElement, pending?: IPendingRetry): void => {
  const current = pendingRetries.get(container);
  if (!current || (pending && current !== pending)) return;
  current.isCancelled = true;
  current.cleanupBlur?.();
  current.cleanupBlur = null;
  pendingRetries.delete(container);
};

interface ILoadProblemProps {
  /** Why it could not be loaded. */
  readonly children: ReactNode;
  readonly isLoading?: boolean | undefined;
  readonly onRetry: () => void;
}

/** Something could not be loaded: says why, with a button that asks for it again. */
export const LoadProblem = ({ children, isLoading = false, onRetry }: ILoadProblemProps) => {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const containerRef = useRef<HTMLElement | null>(null);
  const isRetryingRef = useRef(false);
  const sawLoadingRef = useRef(false);

  useEffect(() => {
    const button = buttonRef.current;
    if (!button) return;
    const container = findContainer(button);
    containerRef.current = container;

    if (container) {
      const pending = pendingRetries.get(container);
      if (pending) {
        clearPending(container, pending);
        const shouldFocusButton =
          pending.rescuedHeading !== null ? document.activeElement === pending.rescuedHeading : isLostFocus();
        if (shouldFocusButton) {
          if (button.disabled) {
            isRetryingRef.current = true;
            sawLoadingRef.current = true;
          } else {
            button.focus();
          }
        }
      }
    }

    return () => {
      if (!isRetryingRef.current || button.isConnected) return;
      isRetryingRef.current = false;
      const targetContainer = containerRef.current;
      if (!targetContainer?.isConnected) return;

      // When `LoadProblem` stayed mounted while loading and now unmounts, the retry succeeded.
      if (sawLoadingRef.current) {
        focusWhenLost({ current: targetContainer });
        return;
      }

      // Otherwise it unmounted as soon as the retry started: rescue focus to the heading if lost,
      // and remember it so a fresh `LoadProblem` from a failed retry can move focus to the new button.
      clearPending(targetContainer);
      const nextPending: IPendingRetry = { rescuedHeading: null, isCancelled: false, cleanupBlur: null };
      pendingRetries.set(targetContainer, nextPending);

      afterPaint(() => {
        if (nextPending.isCancelled || !targetContainer.isConnected || !isLostFocus()) {
          clearPending(targetContainer, nextPending);
          return;
        }
        const heading = focusContainerHeading(targetContainer);
        if (document.activeElement !== heading) return;
        nextPending.rescuedHeading = heading;
        const onBlur = (): void => {
          clearPending(targetContainer, nextPending);
        };
        heading.addEventListener('blur', onBlur, { once: true });
        nextPending.cleanupBlur = () => {
          heading.removeEventListener('blur', onBlur);
        };
      });
    };
  }, []);

  useEffect(() => {
    if (isLoading) {
      if (isRetryingRef.current) sawLoadingRef.current = true;
      return;
    }
    if (!isRetryingRef.current || !sawLoadingRef.current) return;
    isRetryingRef.current = false;
    sawLoadingRef.current = false;
    const button = buttonRef.current;
    if (button?.isConnected && !button.disabled && isLostFocus()) button.focus();
  }, [isLoading]);

  const handleRetry = (): void => {
    const button = buttonRef.current;
    if (button) containerRef.current = findContainer(button);
    isRetryingRef.current = true;
    sawLoadingRef.current = false;
    onRetry();
  };

  return (
    <Alert>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="min-w-0">{children}</span>
        <Button ref={buttonRef} type="button" size="sm" variant="secondary" isLoading={isLoading} onClick={handleRetry}>
          Thử lại
        </Button>
      </div>
    </Alert>
  );
};
