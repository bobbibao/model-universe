import { createServer, type IncomingHttpHeaders } from 'node:http';
import type { AddressInfo } from 'node:net';
import { text } from 'node:stream/consumers';

interface IAnswer {
  readonly status?: number;
  readonly body?: unknown;
  readonly headers?: Readonly<Record<string, string>>;
  /** `https://...`, a page of this same internet. */
  readonly redirectTo?: string;
}
interface IReceived {
  /** `GET shop.example/path`, without the query. */
  readonly route: string;
  readonly headers: IncomingHttpHeaders;
  readonly body: string;
}

/** Every host of the internet on one server of this machine: `fetch` takes the place of the global one. */
export const startFakeInternet = async () => {
  const received: IReceived[] = [];
  const answers = new Map<string, IAnswer>();
  const server = createServer((request, response) => {
    void text(request).then((body) => {
      const route = `${request.method} ${(request.url ?? '').slice(1).split('?')[0]}`;
      received.push({ route, headers: request.headers, body });
      const { status = 200, body: answer = {}, headers, redirectTo } = answers.get(route) ?? { status: 404 };
      if (redirectTo) response.writeHead(302, { Location: redirectTo.replace('https:/', '') }).end();
      else response.writeHead(status, { 'Content-Type': 'application/json', ...headers }).end(JSON.stringify(answer));
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const realFetch = globalThis.fetch;
  return {
    received,
    answer: (route: string, answer: IAnswer) => answers.set(route, answer),
    fetch: async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
      const { host, pathname, search } = new URL(input instanceof Request ? input.url : input);
      const response = await realFetch(`${origin}/${host}${pathname}${search}`, init);
      return Object.defineProperty(response, 'url', { value: response.url.replace(`${origin}/`, 'https://') });
    },
    reset: () => {
      received.length = 0;
      answers.clear();
    },
    close: () => {
      server.closeAllConnections();
      server.close();
    },
  };
};
