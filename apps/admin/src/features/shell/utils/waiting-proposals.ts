const SEARCH_PATH = '/api/v1/admin/agent/server/threads/search';
const SEARCH_BODY = JSON.stringify({
  metadata: { graph: 'improvement' },
  status: 'interrupted',
  limit: 100,
  select: ['thread_id'],
});

/**
 * How many proposals of the agent wait for an answer; undefined without the AI service. Asked directly, so that the
 * pages of the shop never download the Agent Server SDK.
 */
export const countWaitingProposals = async (): Promise<number | undefined> => {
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
