import { Badge, Icon } from '@mu/ui';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';

const REFRESH_MS = 60_000;

/** How many proposals of the agent wait for an answer. Without the AI service it says nothing, not zero. */
export const InboxLink = () => {
  const [count, setCount] = useState<number>();

  useEffect(() => {
    let isGone = false;
    const refresh = async (): Promise<void> => {
      if (document.visibilityState !== 'visible') return;
      // The client of the Agent Server is large, and the first page does not wait for it.
      const { countWaitingProposals } = await import('../agent/proposal');
      const found = await countWaitingProposals().catch(() => undefined);
      if (!isGone) setCount(found);
    };
    void refresh();
    const timer = setInterval(() => void refresh(), REFRESH_MS);
    return () => {
      isGone = true;
      clearInterval(timer);
    };
  }, []);

  return count ? (
    <Link
      to="/agent/inbox"
      aria-label={`${count} đề xuất của Agent chờ duyệt`}
      className="inline-flex min-h-11 items-center gap-1.5 rounded-control px-2 hover:bg-fill focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand dark:hover:bg-boxdark-2"
    >
      <Icon name="spark" size={18} />
      <Badge tone="warning">{count}</Badge>
    </Link>
  ) : null;
};
