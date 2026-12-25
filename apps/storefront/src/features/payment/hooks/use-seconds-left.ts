'use client';

import { useEffect, useState } from 'react';

const SECOND_MS = 1000;
const MINUTE = 60;

/** `04:09` */
export const clockOf = (seconds: number): string =>
  `${String(Math.floor(seconds / MINUTE)).padStart(2, '0')}:${String(seconds % MINUTE).padStart(2, '0')}`;

/** The seconds until a payment ends, by the clock of the server; `null` until they are known. */
export const useSecondsLeft = (expiresAt: string | null | undefined, serverTime: string | undefined): number | null => {
  const [seconds, setSeconds] = useState<number | null>(null);
  useEffect(() => {
    if (!expiresAt) return undefined;
    const offset = serverTime === undefined ? 0 : Date.parse(serverTime) - Date.now();
    const count = (): void => {
      setSeconds(Math.max(0, Math.floor((Date.parse(expiresAt) - Date.now() - offset) / SECOND_MS)));
    };
    count();
    const timer = setInterval(count, SECOND_MS);
    return () => {
      clearInterval(timer);
    };
  }, [expiresAt, serverTime]);
  return seconds;
};
