import { vi } from 'vitest';

export const signedIn = (role: 'ADMIN' | 'STAFF', isOwner = false) => ({
  isOwner,
  // Every admin has both.
  scopes: role === 'ADMIN' ? ['finance', 'compliance'] : [],
  user: {
    id: 7,
    email: 'lan@shop.example',
    firstName: 'Lan',
    lastName: 'Trần',
    role,
    phone: null,
    address: null,
    avatar: null,
    gender: null,
    birthDate: null,
    isActive: true,
    commerceScopes: [],
    createdAt: '2026-01-05T02:00:00.000Z',
    updatedAt: '2026-01-05T02:00:00.000Z',
  },
});

export const NOBODY = { isOwner: false, scopes: [], user: null };

interface IAnswer {
  readonly status?: number;
  readonly body?: unknown;
  /** What the Agent Server streams, in place of a body. */
  readonly events?: readonly { readonly event: string; readonly data: unknown }[];
  readonly headers?: Record<string, string>;
}

export const refusal = (status: number, reason: string, headers: Record<string, string> = {}): IAnswer => ({
  status,
  body: { error: reason, code: 'forbidden', reason },
  headers,
});

type Responder = (body: unknown) => IAnswer;

/** The shell asks the Agent Server how many proposals wait, which is a POST that writes nothing. */
export const isWrite = (call: string): boolean =>
  call.startsWith('POST') && call !== 'POST agent/server/threads/search';

interface ICall {
  readonly call: string;
  readonly body: unknown;
  readonly search: string;
  readonly requestKey: string | null;
}

const bodyOf = async (request: Request): Promise<unknown> => {
  const text = await request.text();
  return request.headers.get('Content-Type')?.includes('json') ? JSON.parse(text) : text || undefined;
};

/**
 * Answers `POST login` and the like below `/api/v1/admin/auth/`, and `GET products` below `/api/v1/admin/`; a call
 * without an answer fails as a dead network does.
 */
export const stubAdminApi = (answers: Readonly<Record<string, Responder>>) => {
  const calls: ICall[] = [];
  vi.stubGlobal('fetch', async (input: Request | string, init?: RequestInit) => {
    // Files are not read: jsdom keeps their bytes to itself.
    const request =
      typeof input === 'string'
        ? new Request(new URL(input, 'http://localhost'), { method: init?.method ?? 'GET' })
        : input;
    const { pathname, search } = new URL(request.url);
    const call = `${request.method} ${pathname.replace(/^\/api\/v1\/admin\/(auth\/)?/, '')}`;
    const sent = await bodyOf(request);
    calls.push({ call, body: sent, search, requestKey: request.headers.get('Idempotency-Key') });
    const responder = answers[call];
    if (!responder) throw new TypeError('fetch failed');
    const { status = 200, body, events, headers = {} } = responder(sent);
    if (events) {
      const text = events.map(({ event, data }) => `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`).join('');
      return new Response(text, { status, headers: { 'Content-Type': 'text/event-stream', ...headers } });
    }
    return new Response(status === 204 ? null : JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json', ...headers },
    });
  });
  return calls;
};
