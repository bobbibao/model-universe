'use client';

import { type ReactNode, useEffect, useRef, useState } from 'react';
import { wantsStillness } from '../../lib/motion';

const DURATION_MS = 900;

const easeOut = (progress: number): number => 1 - (1 - progress) ** 4;

export interface ICountUpProps {
  /** A whole number. */
  readonly value: number;
  /** Draws the number on its way, and the value itself at the end. */
  readonly children: (shown: number) => ReactNode;
}

/** A figure that runs to its value, and from there to the next one. Screen readers hear only the value. */
export const CountUp = ({ value, children }: ICountUpProps) => {
  const [shown, setShown] = useState(() => (wantsStillness() ? value : 0));
  const reached = useRef(shown);

  useEffect(() => {
    const from = reached.current;
    if (from === value) return;
    const isStill = wantsStillness();
    const startedAt = performance.now();
    let frame = 0;
    const move = (now: number): void => {
      const progress = isStill ? 1 : Math.min(1, Math.max(0, now - startedAt) / DURATION_MS);
      const next = progress === 1 ? value : Math.round(from + (value - from) * easeOut(progress));
      reached.current = next;
      setShown(next);
      if (progress < 1) frame = requestAnimationFrame(move);
    };
    frame = requestAnimationFrame(move);
    return () => {
      cancelAnimationFrame(frame);
    };
  }, [value]);

  if (shown === value) return children(value);
  return (
    <>
      <div aria-hidden="true" className="contents">
        {children(shown)}
      </div>
      <div className="sr-only">{children(value)}</div>
    </>
  );
};
