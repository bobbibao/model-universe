import { openLiveStream, type operations } from '@mu/api-client';
import { useCallback, useEffect, useState } from 'react';
import { useSession } from '@/features/session/components/session-provider';

type LiveNotices = operations['NoticesController_stream_v1']['responses'][200]['content']['text/event-stream'];

interface IUnreadNotices {
  readonly count: number;
  /** The newest notice that arrived while the page is open. */
  readonly latestId: number | undefined;
  readonly setCount: (count: number) => void;
}

interface IUnreadState {
  readonly ownerId: number | undefined;
  readonly count: number;
  readonly latestId: number | undefined;
}

/** How many notices the customer has not read, as they arrive. */
export const useUnreadNotices = (): IUnreadNotices => {
  const { account } = useSession();
  const memberId = account?.id;
  const [state, setState] = useState<IUnreadState>({ ownerId: undefined, count: 0, latestId: undefined });

  const setCount = useCallback(
    (count: number): void => {
      setState((current) => ({
        ownerId: memberId,
        count,
        latestId: current.ownerId === memberId ? current.latestId : undefined,
      }));
    },
    [memberId],
  );

  useEffect(() => {
    if (memberId === undefined) return undefined;
    return openLiveStream<LiveNotices>({
      url: '/api/v1/notifications/stream',
      onNews: (news) => {
        setState((current) => ({
          ownerId: memberId,
          count: news.unreadCount,
          latestId:
            news.notices.length > 0 ? news.latestId : current.ownerId === memberId ? current.latestId : undefined,
        }));
      },
    });
  }, [memberId]);

  const isOwn = memberId !== undefined && state.ownerId === memberId;
  return { count: isOwn ? state.count : 0, latestId: isOwn ? state.latestId : undefined, setCount };
};
