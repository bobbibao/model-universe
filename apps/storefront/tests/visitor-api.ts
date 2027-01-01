import { vi } from 'vitest';
import type { Account } from '@/features/session/components/session-provider';

export const ACCOUNT: Account = {
  id: 7,
  email: 'khach@shop.example',
  firstName: 'An',
  lastName: 'Nguyễn',
  phone: '0900000001',
  address: '1 Đường Thử, Quận 1',
  gender: 'F',
  birthDate: null,
  avatar: null,
  role: 'USER',
  commerceScopes: [],
  isActive: true,
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
};

interface ICall {
  readonly route: string;
  readonly body: unknown;
  readonly query: Readonly<Record<string, string>>;
}

type Answer = Readonly<{
  status?: number;
  body?: unknown;
  /** Sent as it comes, instead of `body`. */
  stream?: ReadableStream<Uint8Array>;
  headers?: Record<string, string>;
}>;

export const refusal = (status: number, reason: string, headers: Record<string, string> = {}): Answer => ({
  status,
  body: { error: 'The server says no.', code: 'invalid_request', reason },
  headers,
});

/** What the browser asks the server, and what it gets back: `'POST /api/v1/auth/login'` and an answer. */
export const fakeVisitorApi = (answers: Readonly<Record<string, Answer | ((body: unknown) => Answer)>>) => {
  const calls: ICall[] = [];
  vi.stubGlobal('fetch', async (target: Request | string, init?: RequestInit): Promise<Response> => {
    // A file goes to the address of the storage; the file of jsdom cannot be read back here.
    const request =
      typeof target === 'string'
        ? new Request(new URL(target, globalThis.location.href), { ...init, body: null })
        : target;
    const { pathname, searchParams } = new URL(request.url);
    const route = `${request.method} ${pathname}`;
    const text = await request.text();
    const body: unknown = text === '' ? undefined : JSON.parse(text);
    calls.push({ route, body, query: Object.fromEntries(searchParams) });
    const answer = answers[route];
    if (!answer) throw new Error(`The test has no answer for ${route}.`);
    const { status = 200, body: json, stream, headers } = typeof answer === 'function' ? answer(body) : answer;
    if (stream) return new Response(stream, { status, headers: { 'Content-Type': 'application/x-ndjson' } });
    return new Response(json === undefined ? null : JSON.stringify(json), {
      status: json === undefined && status === 200 ? 204 : status,
      headers: { 'Content-Type': 'application/json', ...headers },
    });
  });
  const callsTo = (route: string) => calls.filter((call) => call.route === route);
  return {
    callsOf: (route: string): readonly unknown[] => callsTo(route).map(({ body }) => body),
    queriesOf: (route: string) => callsTo(route).map(({ query }) => query),
  };
};
