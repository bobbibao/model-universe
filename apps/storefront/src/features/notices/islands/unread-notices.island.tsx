'use client';

import { openLiveStream, type operations } from '@mu/api-client';
import { createContext, type ReactNode, useContext, useEffect, useMemo, useState } from 'react';
import { useSession } from '@/features/session/islands/session-provider.island';

type LiveNotices = operations['NoticesController_stream_v1']['responses'][200]['content']['text/event-stream'];

interface IUnreadNotices {
  readonly count: number;
  /** The newest notice that arrived while the page is open. */
  readonly latestId: number | undefined;
  readonly setCount: (count: number) => void;
}

const UnreadNoticesContext = createContext<IUnreadNotices>({
  count: 0,
  latestId: undefined,
  setCount: () => undefined,
});

/** How many notices the customer has not read, for the menu of the account and the list itself, as they arrive. */
export const UnreadNoticesProvider = ({ children }: { readonly children: ReactNode }) => {
  const { account } = useSession();
  const [count, setCount] = useState(0);
  const [latestId, setLatestId] = useState<number>();
  const memberId = account?.id;

  useEffect(() => {
    if (memberId === undefined) {
      setCount(0);
      return;
    }
    return openLiveStream<LiveNotices>({
      url: '/api/v1/notifications/stream',
      onNews: (news) => {
        setCount(news.unreadCount);
        if (news.notices.length > 0) setLatestId(news.latestId);
      },
    });
  }, [memberId]);

  const unread = useMemo(() => ({ count, latestId, setCount }), [count, latestId]);
  return <UnreadNoticesContext value={unread}>{children}</UnreadNoticesContext>;
};

export const useUnreadNotices = (): IUnreadNotices => useContext(UnreadNoticesContext);
