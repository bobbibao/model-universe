'use client';

import { useRef } from 'react';

/** The same content sent again, after an answer got lost, gets the same key and so counts once. */
export const useRequestKey = (): ((content: unknown) => string) => {
  const request = useRef<{ readonly content: string; readonly key: string }>(undefined);

  return (value) => {
    const content = JSON.stringify(value);
    if (request.current?.content !== content) request.current = { content, key: crypto.randomUUID() };
    return request.current.key;
  };
};
