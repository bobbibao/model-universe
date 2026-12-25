'use client';

import type { AnimationItem } from 'lottie-web';
import { useEffect, useRef, useState } from 'react';

const ANIMATION = '/animations/collection-complete.json';

const loadAnimation = async (container: () => HTMLElement | null): Promise<AnimationItem | undefined> => {
  const [player, answer] = await Promise.all([import('lottie-web'), fetch(ANIMATION)]);
  if (!answer.ok) return undefined;
  const animationData: unknown = await answer.json();
  const host = container();
  if (!host) return undefined;
  return player.default.loadAnimation({ container: host, renderer: 'svg', loop: false, autoplay: true, animationData });
};

/** Moves once, after something was really sent; a plain check mark for who asked for less motion. */
export const SuccessSignal = () => {
  const host = useRef<HTMLDivElement>(null);
  const [isAnimated, setIsAnimated] = useState(false);

  useEffect(() => {
    if (globalThis.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
    let isGone = false;
    let animation: AnimationItem | undefined;
    loadAnimation(() => (isGone ? null : host.current)).then(
      (loaded) => {
        animation = loaded;
        loaded?.addEventListener('DOMLoaded', () => {
          setIsAnimated(true);
        });
      },
      // The check mark stays.
      () => undefined,
    );
    return () => {
      isGone = true;
      animation?.destroy();
    };
  }, []);

  return (
    <div className="relative mx-auto mb-4 h-20 w-20 rounded-full bg-cyan-100" aria-hidden="true">
      <div ref={host} className="absolute inset-0" />
      {isAnimated ? null : (
        <svg viewBox="0 0 80 80" className="h-full w-full">
          <path
            d="M20 40l14 14 28-29"
            fill="none"
            stroke="#126e78"
            strokeWidth="5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      )}
    </div>
  );
};
