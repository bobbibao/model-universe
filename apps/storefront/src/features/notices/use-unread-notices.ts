'use client';

import { openLiveStream, type operations } from '@mu/api-client';
import { useEffect, useState } from 'react';
import { useSession } from '@/features/session/islands/session-provider.island';

type LiveNotices = operations['NoticesController_stream_v1']['responses'][200]['content']['text/event-stream'];

interface IUnreadNotices {
  readonly count: number;
  /** The newest notice that arrived while the page is open. */
  readonly latestId: number | undefined;
  readonly setCount: (count: number) => void;
}

/** How many notices the customer has not read, as they arrive. */
export const useUnreadNotices = (): IUnreadNotices => {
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

  return { count, latestId, setCount };
};
