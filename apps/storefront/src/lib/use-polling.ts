'use client';

import { useEffect, useRef } from 'react';

/** Calls `ask` again and again while `isActive`, never twice at once. What fails is asked again the next time. */
export const usePolling = (ask: () => Promise<void>, intervalMs: number, isActive: boolean): void => {
  const latest = useRef(ask);
  useEffect(() => {
    latest.current = ask;
  }, [ask]);

  useEffect(() => {
    if (!isActive) return undefined;
    let isAsking = false;
    const timer = setInterval(() => {
      if (isAsking) return;
      isAsking = true;
      latest
        .current()
        .catch(() => undefined)
        .finally(() => {
          isAsking = false;
        });
    }, intervalMs);
    return () => {
      clearInterval(timer);
    };
  }, [intervalMs, isActive]);
};
