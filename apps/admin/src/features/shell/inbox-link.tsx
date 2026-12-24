import { Badge, Icon } from '@mu/ui';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';

const REFRESH_MS = 60_000;
const SEARCH_PATH = '/api/v1/admin/agent/server/threads/search';
const SEARCH_BODY = JSON.stringify({
  metadata: { graph: 'improvement' },
  status: 'interrupted',
  limit: 100,
  select: ['thread_id'],
});

/** Reads the waiting count directly so non-agent pages never download the Agent Server SDK. */
const countWaitingProposals = async (): Promise<number | undefined> => {
  const request = new Request(`${globalThis.location.origin}${SEARCH_PATH}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: SEARCH_BODY,
  });
  const response = await globalThis.fetch(request);
  if (!response.ok) return undefined;
  const threads: unknown = await response.json();
  return Array.isArray(threads) ? threads.length : undefined;
};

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
      to="/agent/inbox"
      aria-label={`${count} đề xuất của Agent chờ duyệt`}
      className="inline-flex min-h-11 items-center gap-1.5 rounded-control px-2 hover:bg-fill focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand dark:hover:bg-boxdark-2"
    >
      <Icon name="spark" size={18} />
      <Badge tone="warning">{count}</Badge>
    </Link>
  ) : null;
};
