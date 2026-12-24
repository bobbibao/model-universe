'use client';

import { useCallback, useEffect } from 'react';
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

/** The text of a refusal that stays on the page as long as `error` does; `undefined` without one. */
export const useShownProblem = (error: unknown): string | undefined => {
  const refusalText = useRefusalText();
  const { setAccount } = useSession();
  const isSignedOut = error instanceof ApiProblem && error.isSignedOut;

  useEffect(() => {
    if (isSignedOut) setAccount(null);
  }, [isSignedOut, setAccount]);

  return error === undefined ? undefined : refusalText(error);
};
