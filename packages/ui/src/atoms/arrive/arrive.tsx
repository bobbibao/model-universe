'use client';

import { type ComponentPropsWithoutRef, type CSSProperties, useEffect, useRef, useState } from 'react';
import { cn } from '../../lib/cn';

const STEP_MS = 65;
const ROW_STEP_MS = 75;
/** The rows of a card start when the card itself has nearly stopped. */
const ROWS_START_MS = 320;

const SIDES = {
  left: '[--from-x:-5.5rem] [--from-y:0rem]',
  right: '[--from-x:6.5rem] [--from-y:0rem]',
  above: '[--from-x:0rem] [--from-y:-3.5rem]',
  below: '[--from-x:0rem] [--from-y:5.5rem]',
} as const;

export interface IArriveProps extends ComponentPropsWithoutRef<'div'> {
  /** The side it slides in from: the one of the window it stands closest to. */
  readonly from?: keyof typeof SIDES | undefined;
  /** Its place in the row of things that arrive: each one a moment after the one before it. */
  readonly order?: number | undefined;
}

/**
 * Slides into its place the first time somebody can see it. What should start together with it, such as a bar that
 * grows, can wait for `group-data-[seen=true]/arrive`; for the rows of a list there is `arrivingRow`.
 */
export const Arrive = ({ from = 'below', order = 0, className, style, ...rest }: IArriveProps) => {
  const area = useRef<HTMLDivElement>(null);
  const [isSeen, setIsSeen] = useState(false);
  // Found by scrolling: nobody waits then for the whole row that stood before it.
  const [isLate, setIsLate] = useState(false);

  useEffect(() => {
    if (!area.current || typeof IntersectionObserver === 'undefined') {
      setIsSeen(true);
      return;
    }
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some(({ isIntersecting }) => isIntersecting)) {
        setIsLate(true);
        return;
      }
      setIsSeen(true);
      observer.disconnect();
    });
    observer.observe(area.current);
    return () => {
      observer.disconnect();
    };
  }, []);

  const delayMs = (isLate ? Math.min(order, 2) : order) * STEP_MS;
  return (
    <div
      ref={area}
      data-seen={isSeen ? 'true' : 'false'}
      className={cn(
        'group/arrive animate-arrive [animation-play-state:paused] data-[seen=true]:[animation-play-state:running] print:animate-none',
        SIDES[from],
        className,
      )}
      style={{ '--arrive-delay': `${delayMs}ms`, animationDelay: `${delayMs}ms`, ...style } as CSSProperties}
      {...rest}
    />
  );
};

/** What a row of a list in an `Arrive` needs to slide in from the right after its card, one row after the other. */
export const arrivingRow = (index: number) =>
  ({
    className:
      'animate-arrive-row [animation-play-state:paused] group-data-[seen=true]/arrive:[animation-play-state:running] print:animate-none',
    style: { animationDelay: `calc(var(--arrive-delay, 0ms) + ${ROWS_START_MS + index * ROW_STEP_MS}ms)` },
  }) as const;
