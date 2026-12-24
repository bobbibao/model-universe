'use client';

import { useRef } from 'react';

interface ISent {
  readonly content: string;
  readonly key: string;
}

/** The same content sent again, after an answer got lost, gets the same key and so counts once. */
export const useRequestKey = (): ((value: unknown, slot?: string) => string) => {
  const sent = useRef(new Map<string, ISent>());

  return (value, slot = '') => {
    const content = JSON.stringify(value);
    const before = sent.current.get(slot);
    if (before?.content === content) return before.key;
    const key = crypto.randomUUID();
    sent.current.set(slot, { content, key });
    return key;
  };
};
