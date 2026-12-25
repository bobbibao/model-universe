'use client';

import { useToast } from '@/components/toast';
import { useCallback } from 'react';

/** Copies a text; `done` and `failed` are what the visitor reads, `onCopied` follows a success. */
export const useCopy = (): ((text: string, done: string, failed: string, onCopied?: () => void) => void) => {
  const { notify } = useToast();

  return useCallback(
    (text, done, failed, onCopied) => {
      // Without https the browser has no clipboard at all.
      Promise.resolve()
        .then(() => navigator.clipboard.writeText(text))
        .then(
          () => {
            notify({ tone: 'success', title: done });
            onCopied?.();
          },
          () => {
            notify({ tone: 'warning', title: failed });
          },
        );
    },
    [notify],
  );
};
