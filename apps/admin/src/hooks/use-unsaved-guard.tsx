import { ConfirmDialog } from '@mu/ui';
import { useCallback, useEffect, useRef } from 'react';
import { useBlocker } from 'react-router';

/** Asks before a page with unsaved changes is left. `release` lets the page itself go on after a save. */
export const useUnsavedGuard = (hasChanges: boolean) => {
  const isReleased = useRef(false);
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      hasChanges && !isReleased.current && currentLocation.pathname !== nextLocation.pathname,
  );

  useEffect(() => {
    if (!hasChanges) return;
    const warn = (event: BeforeUnloadEvent): void => {
      event.preventDefault();
    };
    globalThis.addEventListener('beforeunload', warn);
    return () => {
      globalThis.removeEventListener('beforeunload', warn);
    };
  }, [hasChanges]);

  const release = useCallback((): void => {
    isReleased.current = true;
  }, []);

  const question =
    blocker.state === 'blocked' ? (
      <ConfirmDialog
        isOpen
        onOpenChange={() => {
          blocker.reset();
        }}
        tone="danger"
        title="Rời trang khi chưa lưu?"
        description="Các thay đổi trên trang này sẽ mất."
        confirmLabel="Rời trang"
        cancelLabel="Ở lại"
        onConfirm={() => {
          blocker.proceed();
        }}
      />
    ) : null;

  return { question, release };
};
