'use client';

import { useEffect } from 'react';
import { useLocalStorage } from './use-local-storage';

export const COLOR_MODES = ['light', 'dark'] as const;

export type ColorMode = (typeof COLOR_MODES)[number];

const DEFAULT_STORAGE_KEY = 'color-theme';
const DARK_CLASS_NAME = 'dark';

export const useColorMode = (
  storageKey: string = DEFAULT_STORAGE_KEY,
): readonly [ColorMode, (value: ColorMode | ((prev: ColorMode) => ColorMode)) => void] => {
  const [storedMode, setColorMode] = useLocalStorage<ColorMode>(storageKey, 'dark');
  const colorMode: ColorMode = storedMode === 'light' ? 'light' : 'dark';

  useEffect(() => {
    if (typeof document === 'undefined') {
      return;
    }
    const isDark = colorMode === 'dark';
    document.body.classList.toggle(DARK_CLASS_NAME, isDark);
    document.documentElement.classList.toggle(DARK_CLASS_NAME, isDark);
    // Remove the dark class on unmount so navigating from an admin view to a light surface never leaks dark styles.
    return () => {
      document.body.classList.remove(DARK_CLASS_NAME);
      document.documentElement.classList.remove(DARK_CLASS_NAME);
    };
  }, [colorMode]);

  return [colorMode, setColorMode] as const;
};
