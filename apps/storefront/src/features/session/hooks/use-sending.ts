'use client';

import { useCallback, useState } from 'react';
import { useToast } from '@/components/toast';
import { useAccountProblem } from '@/features/account/hooks/use-account-problem';

/** Sends something and says in a message what the server refused; `true` when it was accepted. */
export const useSending = () => {
  const problemText = useAccountProblem();
  const { notify } = useToast();
  const [isSending, setIsSending] = useState(false);

  const send = useCallback(
    async (work: () => Promise<unknown>): Promise<boolean> => {
      setIsSending(true);
      try {
        await work();
        return true;
      } catch (error) {
        notify({ tone: 'danger', title: problemText(error) });
        return false;
      } finally {
        setIsSending(false);
      }
    },
    [notify, problemText],
  );

  return { isSending, send };
};
