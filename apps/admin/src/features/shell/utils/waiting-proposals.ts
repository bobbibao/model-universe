import { ApiProblem, problemMessage } from '../../../lib/api/api-problem';

const SEARCH_PATH = '/api/v1/admin/agent/server/threads/search';
const SEARCH_BODY = JSON.stringify({
  metadata: { graph: 'improvement' },
  status: 'interrupted',
  limit: 100,
  select: ['thread_id'],
});

export type WaitingProposals =
  { readonly count: number; readonly problem?: undefined } | { readonly count?: undefined; readonly problem: string };

/**
 * How many proposals of the agent wait for an answer, or why the AI service did not answer. Asked directly, so that
 * the pages of the shop never download the Agent Server SDK.
 */
export const loadWaitingProposals = async (): Promise<WaitingProposals> => {
  try {
    const request = new Request(`${globalThis.location.origin}${SEARCH_PATH}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: SEARCH_BODY,
    });
    const response = await globalThis.fetch(request);
    if (!response.ok) {
      const answer: unknown = await response.json().catch(() => undefined);
      throw new ApiProblem(response, answer as ConstructorParameters<typeof ApiProblem>[1]);
    }
    const threads: unknown = await response.json();
    return Array.isArray(threads) ? { count: threads.length } : { problem: problemMessage(undefined) };
  } catch (error) {
    return { problem: problemMessage(error) };
  }
};

/** How many proposals of the agent wait for an answer; undefined without the AI service. */
export const countWaitingProposals = async (): Promise<number | undefined> => (await loadWaitingProposals()).count;
