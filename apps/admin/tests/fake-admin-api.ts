import { vi } from 'vitest';

export const signedIn = (role: 'ADMIN' | 'STAFF', isOwner = false) => ({
  isOwner,
  scopes: [],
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
  readonly headers?: Record<string, string>;
}

export const refusal = (status: number, reason: string, headers: Record<string, string> = {}): IAnswer => ({
  status,
  body: { error: reason, code: 'forbidden', reason },
  headers,
});

type Responder = (body: unknown) => IAnswer;

/** Answers `POST login` and the like below `/api/v1/admin/auth/`; a call without an answer fails as a dead network does. */
export const stubAdminApi = (answers: Readonly<Record<string, Responder>>) => {
  const calls: { readonly call: string; readonly body: unknown }[] = [];
  vi.stubGlobal('fetch', async (request: Request) => {
    const call = `${request.method} ${new URL(request.url).pathname.replace('/api/v1/admin/auth/', '')}`;
    const text = await request.text();
    const sent: unknown = text ? JSON.parse(text) : undefined;
    calls.push({ call, body: sent });
    const responder = answers[call];
    if (!responder) throw new TypeError('fetch failed');
    const { status = 200, body, headers = {} } = responder(sent);
    return new Response(status === 204 ? null : JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json', ...headers },
    });
  });
  return calls;
};
