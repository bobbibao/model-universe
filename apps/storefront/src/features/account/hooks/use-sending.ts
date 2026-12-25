'use client';

import { useState } from 'react';
import { useAccountProblem } from './use-account-problem';

/** Sends one thing at a time and words what the server refuses. */
export const useSending = () => {
  const problemText = useAccountProblem();
  const [isSending, setIsSending] = useState(false);
  const [problem, setProblem] = useState<string>();

  const send = async (work: () => Promise<void>): Promise<void> => {
    setProblem(undefined);
    setIsSending(true);
    try {
      await work();
    } catch (error) {
      setProblem(problemText(error));
    } finally {
      setIsSending(false);
    }
  };

  return { isSending, problem, setProblem, send };
};
