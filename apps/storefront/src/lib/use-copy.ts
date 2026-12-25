'use client';

import { useToast } from '@/components/toast';
import { useCallback } from 'react';

/** Copies a text; `done` and `failed` are what the visitor reads. */
export const useCopy = (): ((text: string, done: string, failed: string) => void) => {
  const { notify } = useToast();

  return useCallback(
    (text, done, failed) => {
      // Without https the browser has no clipboard at all.
      Promise.resolve()
        .then(() => navigator.clipboard.writeText(text))
        .then(
          () => {
            notify({ tone: 'success', title: done });
          },
          () => {
            notify({ tone: 'warning', title: failed });
          },
        );
    },
    [notify],
  );
};
