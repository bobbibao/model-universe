'use client';

import { useEffect, useState } from 'react';

export interface ICountdownValue {
  readonly days: number;
  readonly clock: string;
  readonly leftMs: number;
}

const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;
const MINUTE_MS = 60_000;
const SECOND_MS = 1000;

const padTwoDigits = (value: number): string => String(value).padStart(2, '0');

/** `null` until the browser runs it: a clock drawn on the server would differ from the one in the browser. */
export const useCountdown = (endsAt?: string | Date | null): ICountdownValue | null => {
  const targetMs = endsAt ? new Date(endsAt).getTime() : Number.NaN;
  const hasValidTarget = Number.isFinite(targetMs);
  const [nowMs, setNowMs] = useState<number>();

  useEffect(() => {
    if (!hasValidTarget) {
      return;
    }
    setNowMs(Date.now());
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, SECOND_MS);
    return () => {
      clearInterval(timer);
    };
  }, [hasValidTarget, targetMs]);

  if (!hasValidTarget || nowMs === undefined) {
    return null;
  }
  const leftMs = targetMs - nowMs;
  if (leftMs <= 0) {
    return null;
  }
  const days = Math.floor(leftMs / DAY_MS);
  const hours = Math.floor((leftMs % DAY_MS) / HOUR_MS);
  const minutes = Math.floor((leftMs % HOUR_MS) / MINUTE_MS);
  const seconds = Math.floor((leftMs % MINUTE_MS) / SECOND_MS);
  const clock = `${padTwoDigits(hours)}:${padTwoDigits(minutes)}:${padTwoDigits(seconds)}`;

  return { days, clock, leftMs };
};
