'use client';

import { useEffect, useState } from 'react';

export const isMotionReduced = (): boolean => globalThis.matchMedia('(prefers-reduced-motion: reduce)').matches;

export interface ICountUpOptions {
  readonly from?: number;
  readonly delayMs?: number;
  readonly durationMs?: number;
  /** The higher, the faster it starts and the slower it ends. */
  readonly easing?: number;
}

/** Counts to `to` and stands still there; for people who want less motion it is there at once. */
export const useCountUp = (
  to: number,
  { from = 0, delayMs = 0, durationMs = 900, easing = 3 }: ICountUpOptions = {},
): number => {
  const [value, setValue] = useState(from);

  useEffect(() => {
    if (isMotionReduced()) {
      setValue(to);
      return undefined;
    }
    let frame = 0;
    const startsAt = performance.now() + delayMs;
    const tick = (now: number): void => {
      const progress = Math.min(1, Math.max(0, (now - startsAt) / durationMs));
      setValue(Math.round(from + (to - from) * (1 - (1 - progress) ** easing)));
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
    };
  }, [from, to, delayMs, durationMs, easing]);

  return value;
};
