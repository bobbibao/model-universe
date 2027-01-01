'use client';

import { type RefObject, useEffect, useLayoutEffect, useRef } from 'react';
import { EASE_MU } from '../lib/motion';

const FAST_MS = 260;
const SLOW_MS = 420;

export interface ISlidingMark<TArea extends HTMLElement> {
  /** The positioned element around the choices. */
  readonly area: RefObject<TArea | null>;
  /** The ground that lies under the marked choice: absolute, empty, first in the area. */
  readonly mark: RefObject<HTMLSpanElement | null>;
}

const placeIn = (area: HTMLElement, target: HTMLElement) => {
  let [left, top] = [0, 0];
  // Measured through the offsets, which do not see a card that is still arriving.
  for (let node: Element | null = target; node instanceof HTMLElement && node !== area; node = node.offsetParent) {
    left += node.offsetLeft;
    top += node.offsetTop;
  }
  return { left, right: area.clientWidth - left - target.offsetWidth, top, height: target.offsetHeight };
};

/**
 * Slides one ground under whichever element of an area has `data-marked="true"`. The side in front runs ahead of the
 * side behind, so that the ground stretches on its way. `markedKey` tells it that the mark moved.
 */
export const useSlidingMark = <TArea extends HTMLElement>(markedKey: string): ISlidingMark<TArea> => {
  const area = useRef<TArea>(null);
  const mark = useRef<HTMLSpanElement>(null);
  const movedAt = useRef<number>(undefined);
  const last = useRef<ReturnType<typeof placeIn>>(undefined);

  const place = (isMove: boolean): void => {
    if (!area.current || !mark.current) return;
    const target = [...area.current.querySelectorAll<HTMLElement>('[data-marked="true"]')].find(
      (element) => element.closest('[hidden]') === null && element.offsetWidth > 0,
    );
    const { style } = mark.current;
    if (!target) {
      style.opacity = '0';
      last.current = undefined;
      return;
    }
    const next = placeIn(area.current, target);
    const before = last.current;
    last.current = next;
    if (isMove && before) movedAt.current = performance.now();
    const isMoving = movedAt.current !== undefined && performance.now() - movedAt.current < SLOW_MS;
    if (!isMoving) style.transition = 'none';
    else if (isMove && before) {
      const [left, right] = next.left >= before.left ? [SLOW_MS, FAST_MS] : [FAST_MS, SLOW_MS];
      const [top, height] = [Math.round((FAST_MS + SLOW_MS) / 2), FAST_MS];
      style.transition = Object.entries({ left, right, top, height })
        .map(([side, duration]) => `${side} ${duration}ms ${EASE_MU}`)
        .join(', ');
    }
    for (const side of ['left', 'right', 'top', 'height'] as const) style[side] = `${next[side]}px`;
    style.opacity = '1';
  };

  useLayoutEffect(() => {
    place(true);
  }, [markedKey]);

  // The choices can wrap, a list can open, the menu can narrow: the ground then stays under its choice.
  useEffect(() => {
    if (!area.current || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => {
      place(false);
    });
    observer.observe(area.current);
    return () => {
      observer.disconnect();
    };
  }, []);

  return { area, mark };
};
