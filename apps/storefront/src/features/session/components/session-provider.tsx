'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { AnswerOf } from '@/lib/api/api-answer';
import { answerOf, visitorApi } from '@/lib/api/visitor-api';

export type Account = NonNullable<AnswerOf<'/api/v1/auth/me'>['user']>;

type SessionStatus = 'loading' | 'failed' | 'guest' | 'signed-in';

export interface ISession {
  readonly status: SessionStatus;
  /** Only while signed in. */
  readonly account: Account | null;
  /** After signing in or out, or when the account changed. */
  readonly setAccount: (account: Account | null) => void;
  /** Asks the server again who is signed in. */
  readonly refresh: () => Promise<void>;
}

const loadAccount = async (): Promise<Account | null> => (await answerOf(visitorApi().GET('/api/v1/auth/me'))).user;

const SessionContext = createContext<ISession>({
  status: 'loading',
  account: null,
  setAccount: () => undefined,
  refresh: () => Promise.resolve(),
});

/** Who is signed in. The browser asks, so that the pages themselves are the same for every visitor. */
export const SessionProvider = ({ children }: { readonly children: ReactNode }) => {
  const [state, setState] = useState<Pick<ISession, 'status' | 'account'>>({ status: 'loading', account: null });

  const setAccount = useCallback((account: Account | null): void => {
    setState({ status: account ? 'signed-in' : 'guest', account });
  }, []);

  const refresh = useCallback(async (): Promise<void> => {
    try {
      setAccount(await loadAccount());
    } catch {
      setState({ status: 'failed', account: null });
    }
  }, [setAccount]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    // Another tab may have signed out or changed the account; without an answer the page stays as it is.
    const askAgain = (): void => {
      if (document.visibilityState !== 'visible') return;
      loadAccount().then(
        (account) => {
          setState((current) =>
            current.status !== 'loading' && current.account?.id === account?.id
              ? current
              : { status: account ? 'signed-in' : 'guest', account },
          );
        },
        () => undefined,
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
