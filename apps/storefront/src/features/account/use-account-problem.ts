'use client';

import { useCallback } from 'react';
import { useSession } from '@/features/session/islands/session-provider.island';
import { type RefusalTexts, useRefusalText } from '@/lib/use-refusal-text';
import { ApiProblem } from '@/lib/visitor-api';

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
