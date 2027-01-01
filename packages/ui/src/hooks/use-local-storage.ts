'use client';

import { useEffect, useRef, useState } from 'react';

export const useLocalStorage = <TValue>(
  key: string,
  initialValue: TValue,
): readonly [TValue, (value: TValue | ((prev: TValue) => TValue)) => void] => {
  // Restore after hydration, then persist. Writing the initial value first would erase saved state.
  const initialRef = useRef(initialValue);
  const [storedValue, setStoredValue] = useState<TValue>(initialValue);
  const [loadedKey, setLoadedKey] = useState<string | undefined>(undefined);

  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }
    try {
      const saved = window.localStorage.getItem(key);
      setStoredValue(saved !== null ? (JSON.parse(saved) as TValue) : initialRef.current);
    } catch {
      setStoredValue(initialRef.current);
    }
    setLoadedKey(key);
  }, [key]);

  useEffect(() => {
    if (loadedKey !== key || typeof window === 'undefined') {
      return;
    }
    try {
      window.localStorage.setItem(key, JSON.stringify(storedValue));
    } catch {
      // Storage may be unavailable or full.
    }
  }, [key, loadedKey, storedValue]);

  return [storedValue, setStoredValue] as const;
};
