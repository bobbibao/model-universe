'use client';

import { useTranslations } from 'next-intl';
import { useCallback } from 'react';
import { ApiProblem } from './visitor-api';

/** Words what went wrong for the visitor. The page has to load the `refusals` texts. */
export const useRefusalText = (): ((error: unknown) => string) => {
  const t = useTranslations('refusals');

  return useCallback(
    (error) => {
      // What `fetch` throws when no answer came.
      if (error instanceof TypeError) return t('offline');
      if (!(error instanceof ApiProblem)) return t('other');

      const fallback = error.isSignedOut ? 'signedOut' : 'other';
      const message = t(error.reason !== undefined && t.has(error.reason) ? error.reason : fallback);
      return error.retryAfterMinutes > 0 ? t('retryAfter', { message, minutes: error.retryAfterMinutes }) : message;
    },
    [t],
  );
};
