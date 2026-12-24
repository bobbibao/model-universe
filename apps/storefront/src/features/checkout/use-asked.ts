'use client';

import { useDebouncedValue } from '@mu/ui';
import { useCallback, useEffect, useRef, useState } from 'react';

const PAUSE_MS = 250;

interface IAsked<TAnswer> {
  /** The newest answer; the one before stays on the page while a new one is on its way. */
  readonly answer: TAnswer | undefined;
  readonly error: unknown;
  /** The answer is not for what the page shows now. */
  readonly isAsking: boolean;
  readonly askAgain: () => void;
}

/**
 * Asks the server whenever `request` changes in content, after a short pause; `null` asks nothing. Of answers that
 * cross on their way only the one to the newest request counts.
 */
export const useAsked = <TRequest, TAnswer>(
  request: TRequest | null,
  ask: (request: TRequest) => Promise<TAnswer>,
): IAsked<TAnswer> => {
  const content = request === null ? null : JSON.stringify(request);
  const settled = useDebouncedValue(content, PAUSE_MS);
  const [round, setRound] = useState(0);
  const [state, setState] = useState<{
    readonly key?: string;
    readonly answer?: TAnswer | undefined;
    readonly error?: unknown;
  }>({});
  const latestAsk = useRef(ask);
  useEffect(() => {
    latestAsk.current = ask;
  }, [ask]);

  const keyOf = (text: string): string => `${String(round)} ${text}`;

  useEffect(() => {
    if (settled === null) return undefined;
    const key = keyOf(settled);
    let isCurrent = true;
    latestAsk.current(JSON.parse(settled) as TRequest).then(
      (answer) => {
        if (isCurrent) setState({ key, answer });
      },
      (error: unknown) => {
        if (isCurrent) setState((before) => ({ key, error, answer: before.answer }));
      },
    );
    return () => {
      isCurrent = false;
    };
  }, [settled, round]);

  const askAgain = useCallback(() => {
    setRound((count) => count + 1);
  }, []);

  if (content === null) return { answer: undefined, error: undefined, isAsking: false, askAgain };
  return { answer: state.answer, error: state.error, isAsking: state.key !== keyOf(content), askAgain };
};
