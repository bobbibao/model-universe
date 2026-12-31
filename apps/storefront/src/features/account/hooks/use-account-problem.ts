import { useCallback, useEffect, useRef } from 'react';
import { useSession } from '@/features/session/components/session-provider';
import { type RefusalTexts, useRefusalText } from '@/hooks/use-refusal-text';
import { ApiProblem } from '@/lib/api/visitor-api';

/** The text of a refusal. When the session is over, the page asks the person to sign in again. */
export const useAccountProblem = (texts?: RefusalTexts): ((error: unknown) => string) => {
  const refusalText = useRefusalText(texts);
  const { setAccount } = useSession();
  const isMounted = useRef(true);

  useEffect(() => {
    isMounted.current = true;
    return () => {
      isMounted.current = false;
    };
  }, []);

  return useCallback(
    (error) => {
      if (isMounted.current && error instanceof ApiProblem && error.isSignedOut) setAccount(null);
      return refusalText(error);
    },
    [refusalText, setAccount],
  );
};
