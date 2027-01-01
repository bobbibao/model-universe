import { type RefObject, useEffect, useRef } from 'react';

/** Keeps `--own-height` of an element at its height, for a style that depends on whether it fits the screen. */
export const useOwnHeight = <TElement extends HTMLElement>(): RefObject<TElement | null> => {
  const ref = useRef<TElement>(null);

  useEffect(() => {
    const element = ref.current;
    if (!element) return undefined;
    const observer = new ResizeObserver(() => {
      element.style.setProperty('--own-height', `${element.offsetHeight}px`);
    });
    observer.observe(element);
    return () => {
      observer.disconnect();
    };
  }, []);

  return ref;
};
