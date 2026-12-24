'use client';

import { useSyncExternalStore } from 'react';

const STORAGE_KEY = 'mu-motion-paused';
const CHANGE_EVENT = 'mu-motion-change';

/** Holds for this visit where the browser keeps nothing. */
let isPausedNow = false;

const read = (): boolean => {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === 'true';
  } catch {
    return isPausedNow;
  }
};

const subscribe = (onChange: () => void): (() => void) => {
  window.addEventListener(CHANGE_EVENT, onChange);
  window.addEventListener('storage', onChange);
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange);
    window.removeEventListener('storage', onChange);
  };
};

const setPaused = (isPaused: boolean): void => {
  isPausedNow = isPaused;
  try {
    window.localStorage.setItem(STORAGE_KEY, String(isPaused));
  } catch {
    // The choice lasts until the page closes.
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
};

/** Whether the visitor stopped everything on the page that moves by itself, and the way to change it. */
export const useMotionPause = (): readonly [boolean, (isPaused: boolean) => void] => [
  useSyncExternalStore(subscribe, read, () => false),
  setPaused,
];
