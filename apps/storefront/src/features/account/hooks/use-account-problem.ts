import { useCallback } from 'react';
import { useSession } from '@/features/session/components/session-provider';
import { type RefusalTexts, useRefusalText } from '@/hooks/use-refusal-text';
import { ApiProblem } from '@/lib/api/visitor-api';

/** The text of a refusal. When the session is over, the page asks the person to sign in again. */
export const useAccountProblem = (texts?: RefusalTexts): ((error: unknown) => string) => {
  const refusalText = useRefusalText(texts);
  const { setAccount } = useSession();

  return useCallback(
    (error) => {
      if (error instanceof ApiProblem && error.isSignedOut) setAccount(null);
      return refusalText(error);
    },
    [refusalText, setAccount],
  );
};
