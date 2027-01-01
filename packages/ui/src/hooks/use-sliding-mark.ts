'use client';

import { type RefObject, useEffect, useLayoutEffect, useRef } from 'react';
import { springTo } from '../lib/motion';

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
  return { left, top, width: target.offsetWidth, height: target.offsetHeight };
};
type Place = ReturnType<typeof placeIn>;

/** Where somebody sees the mark now, which on its way is not where it will lie. */
const seenPlace = (mark: HTMLElement, rest: Place): Place => {
  const transform = typeof DOMMatrixReadOnly === 'undefined' ? 'none' : getComputedStyle(mark).transform;
  if (transform === 'none' || transform === '') return rest;
  const { a, d, e, f } = new DOMMatrixReadOnly(transform);
  return { left: rest.left + e, top: rest.top + f, width: rest.width * a, height: rest.height * d };
};

/**
 * Slides one ground under whichever element of an area has `data-marked="true"`, on a soft spring. It lies in its new
 * place at once and only looks as if it still came from the old one, so that nothing around it has to be laid out again
 * on the way. `markedKey` tells it that the mark moved.
 */
export const useSlidingMark = <TArea extends HTMLElement>(markedKey: string): ISlidingMark<TArea> => {
  const area = useRef<TArea>(null);
  const mark = useRef<HTMLSpanElement>(null);
  const last = useRef<Place>(undefined);
  const slide = useRef<Animation>(undefined);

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
    const before = isMove && last.current ? seenPlace(mark.current, last.current) : undefined;
    last.current = next;
    for (const side of ['left', 'top', 'width', 'height'] as const) style[side] = `${next[side]}px`;
    style.opacity = '1';
    if (!before) return;
    slide.current?.cancel();
    slide.current = springTo(mark.current, [
      {
        transformOrigin: '0 0',
        transform: `translate(${before.left - next.left}px, ${before.top - next.top}px) scale(${before.width / next.width}, ${before.height / next.height})`,
      },
      { transformOrigin: '0 0', transform: 'none' },
    ]);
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
