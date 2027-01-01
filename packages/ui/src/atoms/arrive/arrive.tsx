'use client';

import { type ComponentPropsWithoutRef, useEffect, useRef, useState } from 'react';
import { cn } from '../../lib/cn';

const STEP_MS = 65;

export interface IArriveProps extends ComponentPropsWithoutRef<'div'> {
  /** Its place in the row of things that arrive: each one a moment after the one before it. */
  readonly order?: number | undefined;
}

/**
 * Comes up into its place the first time somebody can see it. What should start together with it, such as a bar that
 * grows, can wait for `group-data-[seen=true]/arrive`.
 */
export const Arrive = ({ order = 0, className, style, ...rest }: IArriveProps) => {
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

  return (
    <div
      ref={area}
      data-seen={isSeen ? 'true' : 'false'}
      className={cn(
        'group/arrive animate-arrive [animation-play-state:paused] data-[seen=true]:[animation-play-state:running] print:animate-none',
        className,
      )}
      style={{ animationDelay: `${(isLate ? Math.min(order, 2) : order) * STEP_MS}ms`, ...style }}
      {...rest}
    />
  );
};
