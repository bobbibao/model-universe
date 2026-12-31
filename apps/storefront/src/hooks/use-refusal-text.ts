import { useTranslations } from 'next-intl';
import { useCallback } from 'react';
import { ApiProblem, ApiTimeoutError } from '../lib/api/visitor-api';

/** `saved.refusals` are the few that the cards of products need, so that not every page loads all the others. */
export type RefusalTexts = 'refusals' | 'saved.refusals';

const isTimeoutError = (error: unknown): boolean =>
  error instanceof ApiTimeoutError || (error instanceof DOMException && error.name === 'TimeoutError');

/** Words what went wrong for the visitor. The page has to load the texts. */
export const useRefusalText = (texts: RefusalTexts = 'refusals'): ((error: unknown) => string) => {
  const t = useTranslations(texts);

  return useCallback(
    (error) => {
      if (isTimeoutError(error)) return t(t.has('timeout') ? 'timeout' : 'offline');
      // What `fetch` throws when no answer came.
      if (error instanceof TypeError) return t('offline');
      if (!(error instanceof ApiProblem)) return t('other');

      const fallback = error.isSignedOut
        ? 'signedOut'
        : error.isTooManyRequests
          ? 'TOO_MANY_REQUESTS'
          : error.isConflict && t.has('conflict')
            ? 'conflict'
            : 'other';
      const message = t(error.reason !== undefined && t.has(error.reason) ? error.reason : fallback);
      return error.retryAfterMinutes > 0 ? t('retryAfter', { message, minutes: error.retryAfterMinutes }) : message;
    },
    [t],
  );
};
