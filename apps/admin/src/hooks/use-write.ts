import { useCallback, useRef, useState } from 'react';
import { ApiProblem, problemMessage } from '../lib/api/api-problem';

interface IWriteResult {
  readonly isDone: boolean;
  /** Why the server refused it, such as PRICE_CHANGED. */
  readonly reason?: string | undefined;
}

/** Runs a write once at a time and keeps the reason, in Vietnamese, when the server refuses it. */
export const useWrite = () => {
  const [isBusy, setIsBusy] = useState(false);
  const [problem, setProblem] = useState<string>();
  const inFlight = useRef(false);
  const attempt = useRef<{ readonly body: string; readonly key: string } | null>(null);

  /** The same body keeps its Idempotency-Key until it went through, so a retry after a lost answer writes nothing twice. */
  const headersFor = useCallback((request: unknown): { readonly 'idempotency-key': string } => {
    const body = JSON.stringify(request);
    if (attempt.current?.body !== body) attempt.current = { body, key: crypto.randomUUID() };
    return { 'idempotency-key': attempt.current.key };
  }, []);

  const write = useCallback(async (action: () => Promise<void>): Promise<IWriteResult> => {
    if (inFlight.current) return { isDone: false };
    inFlight.current = true;
    setIsBusy(true);
    setProblem(undefined);
    try {
      await action();
      attempt.current = null;
      return { isDone: true };
    } catch (error) {
      setProblem(problemMessage(error));
      return { isDone: false, reason: error instanceof ApiProblem ? error.reason : undefined };
    } finally {
      inFlight.current = false;
      setIsBusy(false);
    }
  }, []);

  const clearProblem = useCallback((): void => {
    setProblem(undefined);
  }, []);

  return { write, headersFor, isBusy, problem, clearProblem };
};
