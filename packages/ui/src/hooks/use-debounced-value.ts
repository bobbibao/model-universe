'use client';

import { useEffect, useState } from 'react';

const DEFAULT_DEBOUNCE_MS = 300;

export const useDebouncedValue = <TValue>(value: TValue, delayMs: number = DEFAULT_DEBOUNCE_MS): TValue => {
  const [debouncedValue, setDebouncedValue] = useState<TValue>(value);
  const isImmediate = !Number.isFinite(delayMs) || delayMs <= 0;

  useEffect(() => {
    if (isImmediate) {
      setDebouncedValue(value);
      return;
    }
    const timer = setTimeout(() => {
      setDebouncedValue(value);
    }, delayMs);
    return () => {
      clearTimeout(timer);
    };
  }, [delayMs, isImmediate, value]);

  return isImmediate ? value : debouncedValue;
};
