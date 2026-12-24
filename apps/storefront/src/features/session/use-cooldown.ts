'use client';

import { useCallback, useEffect, useState } from 'react';

const ONE_SECOND_MS = 1000;

/** Counts down before something may be repeated; the seconds left, 0 when it may. */
export const useCooldown = (): { readonly secondsLeft: number; readonly start: (seconds: number) => void } => {
  const [endsAt, setEndsAt] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(0);

  useEffect(() => {
    if (endsAt === 0) return undefined;
    // From the clock, so that a phone that slept does not wait longer.
    const timer = window.setInterval(() => {
      const left = Math.max(0, Math.ceil((endsAt - Date.now()) / ONE_SECOND_MS));
      setSecondsLeft(left);
      if (left === 0) setEndsAt(0);
    }, ONE_SECOND_MS / 2);
    return () => {
      window.clearInterval(timer);
    };
  }, [endsAt]);

  const start = useCallback((seconds: number): void => {
    setSecondsLeft(seconds);
    setEndsAt(seconds === 0 ? 0 : Date.now() + seconds * ONE_SECOND_MS);
  }, []);

  return { secondsLeft, start };
};
