'use client';

import { createContext, type ReactNode, useContext, useEffect, useMemo, useState } from 'react';
import { useSession } from '@/features/session/islands/session-provider.island';
import { answerOf, visitorApi } from '@/lib/visitor-api';

interface IUnreadNotices {
  readonly count: number;
  readonly setCount: (count: number) => void;
}

const UnreadNoticesContext = createContext<IUnreadNotices>({ count: 0, setCount: () => undefined });

/** How many notices the customer has not read, for the menu of the account and the list itself. */
export const UnreadNoticesProvider = ({ children }: { readonly children: ReactNode }) => {
  const { account } = useSession();
  const [count, setCount] = useState(0);
  const memberId = account?.id;

  useEffect(() => {
    if (memberId === undefined) {
      setCount(0);
      return;
    }
    const params = { query: { perPage: 1 } };
    answerOf(visitorApi().GET('/api/v1/notifications', { params })).then(
      ({ unreadCount }) => {
        setCount(unreadCount);
      },
      // The menu works without the number, and the list says what went wrong.
      () => undefined,
    );
  }, [memberId]);

  const unread = useMemo(() => ({ count, setCount }), [count]);
  return <UnreadNoticesContext value={unread}>{children}</UnreadNoticesContext>;
};

export const useUnreadNotices = (): IUnreadNotices => useContext(UnreadNoticesContext);
