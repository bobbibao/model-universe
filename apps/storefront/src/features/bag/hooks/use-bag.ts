'use client';

import { useMemo, useSyncExternalStore } from 'react';
import { addToBag, type IBagItem, parseBag, setQuantity, takeOutOfBag } from '../utils/bag';

const STORAGE_KEY = 'cart';
const EMPTY: readonly IBagItem[] = [];

const listeners = new Set<() => void>();
let known: { readonly text: string | null; readonly items: readonly IBagItem[] } = { text: null, items: EMPTY };

const readBag = (): readonly IBagItem[] => {
  try {
    const text = localStorage.getItem(STORAGE_KEY);
    if (text !== known.text) known = { text, items: parseBag(text) };
  } catch {
    // Without storage the bag lives as long as the page.
  }
  return known.items;
};

const writeBag = (items: readonly IBagItem[]): void => {
  const text = JSON.stringify(items);
  known = { text, items };
  try {
    localStorage.setItem(STORAGE_KEY, text);
  } catch {
    // As above.
  }
  for (const listener of listeners) listener();
};

const subscribe = (listener: () => void): (() => void) => {
  listeners.add(listener);
  // Another tab of the shop changed the bag.
  globalThis.addEventListener('storage', listener);
  return () => {
    listeners.delete(listener);
    globalThis.removeEventListener('storage', listener);
  };
};

const ACTIONS = {
  add: (...added: readonly IBagItem[]): void => {
    writeBag(addToBag(readBag(), added));
  },
  /** 0 takes the product out. */
  setQuantity: (productId: number, quantity: number): void => {
    writeBag(setQuantity(readBag(), productId, quantity));
  },
  takeOut: (taken: readonly IBagItem[]): void => {
    writeBag(takeOutOfBag(readBag(), taken));
  },
  clear: (): void => {
    writeBag(EMPTY);
  },
};

type Bag = typeof ACTIONS & {
  readonly items: readonly IBagItem[];
  /** The server does not know the bag: `false` until the browser has read it. */
  readonly isReady: boolean;
};

/** The bag of this browser. What is in it costs and how much is left is asked from the server. */
export const useBag = (): Bag => {
  const items = useSyncExternalStore<readonly IBagItem[] | null>(subscribe, readBag, () => null);
  return useMemo(() => ({ ...ACTIONS, items: items ?? EMPTY, isReady: items !== null }), [items]);
};
