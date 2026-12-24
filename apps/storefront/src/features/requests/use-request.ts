'use client';

import { useCallback, useEffect, useState } from 'react';
import { ApiProblem } from '@/lib/visitor-api';

/** Somebody at the shop took a step in the meantime. */
const CHANGED: ReadonlySet<string | undefined> = new Set([
  'BUYBACK_STATE_CHANGED',
  'PARTNER_STATE_CHANGED',
  'PAWN_STATE_CHANGED',
  'PAWN_STATEMENT_STALE',
  'STOCK_CHANGED',
]);

/** One request with its steps. `ask` keeps its identity between renders. */
export const useRequest = <TRequest>(ask: () => Promise<TRequest>) => {
  const [request, setRequest] = useState<TRequest>();
  const [error, setError] = useState<unknown>();

  const reload = useCallback(async (): Promise<void> => {
    setError(undefined);
    try {
      setRequest(await ask());
    } catch (failure) {
      setError(failure);
    }
  }, [ask]);

  useEffect(() => {
    void reload();
  }, [reload]);

  // Shows what the server made of a step. A refused step shows the request as it is now, and the refusal.
  const step = async (send: () => Promise<TRequest>): Promise<void> => {
    try {
      setRequest(await send());
    } catch (failure) {
      if (failure instanceof ApiProblem && CHANGED.has(failure.reason)) await reload();
      throw failure;
    }
  };

  return { request, error, reload, step };
};
