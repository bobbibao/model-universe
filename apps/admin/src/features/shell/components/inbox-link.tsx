import { Badge, Icon } from '@mu/ui';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { HEADER_BUTTON } from '../utils/header-button';
import { countWaitingProposals } from '../utils/waiting-proposals';

const REFRESH_MS = 60_000;
/** How many proposals of the agent wait for an answer. Without the AI service it says nothing, not zero. */
export const InboxLink = () => {
  const [count, setCount] = useState<number>();

  useEffect(() => {
    let isGone = false;
    const refresh = async (): Promise<void> => {
      if (document.visibilityState !== 'visible') return;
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
      to="/ai/inbox"
      aria-label={`${count} đề xuất của AI chờ duyệt`}
      className={`inline-flex min-h-11 items-center gap-1.5 px-2.5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 ${HEADER_BUTTON}`}
    >
      <Icon name="spark" size={18} />
      <Badge tone="warning">{count}</Badge>
    </Link>
  ) : null;
};
