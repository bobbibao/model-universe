export type AgentServerMethod = 'GET' | 'POST';

const ID = '[A-Za-z0-9-]+';

/** What the admin site needs of the Agent Server, nothing else: no deleting, no store writes, no schedules. */
const ROUTES: Readonly<Record<AgentServerMethod, readonly RegExp[]>> = {
  POST: [
    '/threads',
    '/threads/search',
    `/threads/${ID}/history`,
    `/threads/${ID}/runs`,
    `/threads/${ID}/runs/stream`,
    `/threads/${ID}/runs/wait`,
    `/threads/${ID}/runs/${ID}/cancel`,
    '/runs',
    '/store/items/search',
    '/assistants/search',
  ].map((path) => new RegExp(`^${path}$`)),
  GET: [
    `/threads/${ID}`,
    `/threads/${ID}/state`,
    `/threads/${ID}/history`,
    `/threads/${ID}/runs/${ID}`,
    `/threads/${ID}/runs/${ID}/join`,
    `/threads/${ID}/runs/${ID}/stream`,
    '/store/items',
    `/assistants/${ID}/schemas`,
  ].map((path) => new RegExp(`^${path}$`)),
};
const THREAD_RUN = new RegExp(`^/threads/(${ID})/runs(?:/stream|/wait)?$`);

export const isAllowedRoute = (method: AgentServerMethod, path: string): boolean =>
  ROUTES[method].some((route) => route.test(path));

/** The thread a new run is started in; `null` for every other route. */
export const threadOfRun = (path: string): string | null => THREAD_RUN.exec(path)?.[1] ?? null;

export const isStreamRoute = (path: string): boolean => path.endsWith('/stream');
