'use client';

import { useEffect, useRef } from 'react';
import { useToast } from '@/components/toast';
import { useAccountProblem } from '@/features/account/hooks/use-account-problem';

/** Says once why a question to the shop had no answer. */
export const useProblemToast = (error: unknown): void => {
  const { notify } = useToast();
  const problemText = useAccountProblem();
  const say = useRef<(problem: unknown) => void>(undefined);
  useEffect(() => {
    say.current = (problem) => {
      notify({ tone: 'danger', title: problemText(problem) });
    };
  }, [notify, problemText]);
  useEffect(() => {
    if (error !== undefined) say.current?.(error);
  }, [error]);
};
