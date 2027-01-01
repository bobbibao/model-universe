import { EASE_MU, wantsStillness } from '@mu/ui';
import { useLayoutEffect, useRef } from 'react';

const GLIDE = { duration: 340, easing: EASE_MU } as const;

/**
 * The menu gets wide or narrow in one step for the layout, and what is seen glides there: the page is measured once
 * instead of on every frame, however long its tables are. The margin of the menu takes up what its width still lacks,
 * so nothing beside it moves for the layout, and the page follows with a transform.
 */
export const useMenuGlide = (isNarrow: boolean): void => {
  const lastWidth = useRef<number>(undefined);
  const running = useRef<readonly Animation[]>([]);
  useLayoutEffect(() => {
    const [menu, page] = ['sidebar', 'body'].map((slot) =>
      document.querySelector<HTMLElement>(`[data-slot="admin-${slot}"]`),
    );
    if (!menu || !page) return;
    // Pressed again on the way: on from where it is.
    const from = running.current.some(({ playState }) => playState === 'running')
      ? menu.getBoundingClientRect().width
      : lastWidth.current;
    for (const animation of running.current) animation.cancel();
    running.current = [];
    const to = menu.getBoundingClientRect().width;
    lastWidth.current = to;
    if (from === undefined || from === to || typeof menu.animate !== 'function' || wantsStillness()) return;
    running.current = [
      menu.animate(
        [
          { width: `${from}px`, marginRight: `${to - from}px` },
          { width: `${to}px`, marginRight: '0px' },
        ],
        GLIDE,
      ),
      page.animate([{ transform: `translateX(${from - to}px)` }, { transform: 'none' }], GLIDE),
    ];
  }, [isNarrow]);
};
