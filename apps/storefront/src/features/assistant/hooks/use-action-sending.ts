import { useState } from 'react';
import { useAccountProblem } from '@/features/account/hooks/use-account-problem';

/** Sends one thing at a time; what the server refuses is said beside it, not in a message over the page. */
export const useActionSending = () => {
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
