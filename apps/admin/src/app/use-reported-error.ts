import { reportPageError } from '@mu/api-client';
import { useEffect, useState } from 'react';
import { isRouteErrorResponse } from 'react-router';
import { ApiProblem } from '../lib/api/api-problem';

const CONNECTION_LOST = /failed to fetch|fetch failed|load failed|networkerror|connection lost/i;

/** Refusals of the API, cancelled fetches, route status responses, and lost connections are not faults of the page. */
export const isPageCrash = (error: unknown): boolean => {
  if (error instanceof ApiProblem || isRouteErrorResponse(error)) return false;
  if (error instanceof Error) {
    if (error.name === 'AbortError') return false;
    if (error instanceof TypeError && CONNECTION_LOST.test(error.message)) return false;
  }
  return true;
};

/** Reports an unexpected failure of the page once and returns the code staff can quote in `/incidents`. */
export const useReportedError = (error: unknown): string | undefined => {
  const isCrash = isPageCrash(error);
  const [reference, setReference] = useState<string>();

  useEffect(() => {
    if (!isCrash) return;
    const message = error instanceof Error ? error.message : String(error);
    const detail = error instanceof Error ? error.stack : undefined;
    setReference(
      reportPageError({ message: message || 'Unknown error', code: 'PAGE_CRASH', ...(detail && { detail }) }),
    );
  }, [error, isCrash]);

  return isCrash ? reference : undefined;
};
