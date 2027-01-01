'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { AnswerOf } from '@/lib/api/api-answer';
import { answerOf, ApiProblem, visitorApi } from '@/lib/api/visitor-api';

export type Account = NonNullable<AnswerOf<'/api/v1/auth/me'>['user']>;

type SessionStatus = 'loading' | 'failed' | 'guest' | 'signed-in';

export interface ISession {
  readonly status: SessionStatus;
  /** Only while signed in. */
  readonly account: Account | null;
  /** Why checking the session failed, when `status` is `'failed'`. */
  readonly error?: unknown;
  /** After signing in or out, or when the account changed. */
  readonly setAccount: (account: Account | null) => void;
  /** Asks the server again who is signed in. */
  readonly refresh: () => Promise<void>;
}

export const loadAccount = async (): Promise<Account | null> =>
  (await answerOf(visitorApi().GET('/api/v1/auth/me'))).user;

const SessionContext = createContext<ISession>({
  status: 'loading',
  account: null,
  error: undefined,
  setAccount: () => undefined,
  refresh: () => Promise.resolve(),
});

/** Who is signed in. The browser asks, so that the pages themselves are the same for every visitor. */
export const SessionProvider = ({ children }: { readonly children: ReactNode }) => {
  const [state, setState] = useState<Pick<ISession, 'status' | 'account' | 'error'>>({
    status: 'loading',
    account: null,
    error: undefined,
  });
  const latestCheck = useRef(0);

  const setAccount = useCallback((account: Account | null): void => {
    latestCheck.current += 1;
    setState({ status: account ? 'signed-in' : 'guest', account, error: undefined });
  }, []);

  const refresh = useCallback(async (): Promise<void> => {
    latestCheck.current += 1;
    const check = latestCheck.current;
    setState((current) =>
      current.status === 'failed' ? { status: 'loading', account: null, error: undefined } : current,
    );
    try {
      const account = await loadAccount();
      if (latestCheck.current !== check) return;
      setState({ status: account ? 'signed-in' : 'guest', account, error: undefined });
    } catch (error) {
      if (latestCheck.current !== check) return;
      if (error instanceof ApiProblem && error.isSignedOut) {
        setState({ status: 'guest', account: null, error: undefined });
        return;
      }
      setState({ status: 'failed', account: null, error });
    }
  }, []);

  useEffect(() => {
    void refresh();
    return () => {
      latestCheck.current += 1;
    };
  }, [refresh]);

  useEffect(() => {
    // Another tab may have signed out or changed the account; without an answer the page stays as it is.
    const askAgain = (): void => {
      if (document.visibilityState !== 'visible') return;
      latestCheck.current += 1;
      const check = latestCheck.current;
      loadAccount().then(
        (account) => {
          if (latestCheck.current !== check) return;
          setState((current) =>
            current.status !== 'loading' && current.status !== 'failed' && current.account?.id === account?.id
              ? current
              : { status: account ? 'signed-in' : 'guest', account, error: undefined },
          );
        },
        (error: unknown) => {
          if (latestCheck.current !== check) return;
          if (error instanceof ApiProblem && error.isSignedOut) {
            setState({ status: 'guest', account: null, error: undefined });
            return;
          }
          setState((current) => (current.status === 'loading' ? { status: 'failed', account: null, error } : current));
        },
      );
    };
    document.addEventListener('visibilitychange', askAgain);
    return () => {
      document.removeEventListener('visibilitychange', askAgain);
    };
  }, []);

  const session = useMemo(() => ({ ...state, setAccount, refresh }), [state, setAccount, refresh]);

  return <SessionContext value={session}>{children}</SessionContext>;
};

export const useSession = (): ISession => useContext(SessionContext);
