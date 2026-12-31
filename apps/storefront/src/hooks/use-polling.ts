import { useEffect, useRef } from 'react';

/** Calls `ask` again and again while `isActive` and the page is visible, never twice at once. */
export const usePolling = (ask: () => Promise<void>, intervalMs: number, isActive: boolean): void => {
  const latest = useRef(ask);
  useEffect(() => {
    latest.current = ask;
  }, [ask]);

  useEffect(() => {
    if (!isActive) return undefined;
    let isAsking = false;
    let timer: ReturnType<typeof setInterval> | undefined;

    const poll = (): void => {
      if (isAsking || document.visibilityState === 'hidden') return;
      isAsking = true;
      latest
        .current()
        .catch(() => undefined)
        .finally(() => {
          isAsking = false;
        });
    };
    const stop = (): void => {
      clearInterval(timer);
      timer = undefined;
    };
    const start = (): void => {
      if (timer !== undefined || document.visibilityState === 'hidden') return;
      timer = setInterval(poll, intervalMs);
    };
    const onVisibilityChange = (): void => {
      if (document.visibilityState === 'hidden') {
        stop();
        return;
      }
      poll();
      start();
    };

    start();
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      stop();
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [intervalMs, isActive]);
};
