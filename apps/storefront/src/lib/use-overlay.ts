'use client';

import { useCallback, useEffect, useState } from 'react';
import { lockPageScroll } from './scroll-lock';
import { isMotionReduced } from './use-count-up';

/** What covers the whole screen: the page stands still behind it, and it leaves after `leaveMs`. */
export const useOverlay = <TContent>(leaveMs: number) => {
  const [content, setContent] = useState<TContent>();
  const [isClosing, setIsClosing] = useState(false);
  const isOpen = content !== undefined;

  const show = useCallback((next: TContent): void => {
    setIsClosing(false);
    setContent(() => next);
  }, []);
  const close = useCallback((): void => {
    setIsClosing(true);
  }, []);

  useEffect(() => {
    if (!isClosing) return undefined;
    const timer = setTimeout(
      () => {
        setContent(undefined);
        setIsClosing(false);
      },
      isMotionReduced() ? 0 : leaveMs,
    );
    return () => {
      clearTimeout(timer);
    };
  }, [isClosing, leaveMs]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const release = lockPageScroll({ keepsScrollbarGap: true });
    const onKeyDown = ({ key }: KeyboardEvent): void => {
      if (key === 'Escape') close();
    };
    addEventListener('keydown', onKeyDown);
    return () => {
      release();
      removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, close]);

  return { content, isClosing, show, close };
};
