import { Client } from '@langchain/langgraph-sdk';
import { ApiProblem } from '../../../lib/api/api-problem';

const askAgent: typeof fetch = async (input, init) => {
  const response = await globalThis.fetch(new Request(input, init));
  if (response.ok) return response;
  const answer: unknown = await response.json().catch(() => undefined);
  throw new ApiProblem(response, answer as ConstructorParameters<typeof ApiProblem>[1]);
};

/** The Agent Server behind the server of the shop, which checks and signs; a decision is never sent twice by itself. */
export const agentClient = new Client({
  apiUrl: `${globalThis.location.origin}/api/v1/admin/agent/server`,
  apiKey: null,
  callerOptions: { maxRetries: 0, fetch: askAgent },
});
