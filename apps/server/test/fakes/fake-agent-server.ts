import { createServer, type IncomingHttpHeaders } from 'node:http';
import type { AddressInfo } from 'node:net';
import { text } from 'node:stream/consumers';

interface IReceived {
  readonly route: string;
  readonly headers: IncomingHttpHeaders;
  readonly body: unknown;
}

/** An Agent Server that listens on this machine, remembers what it was asked and answers what a test told it. */
export const startAgentServer = async () => {
  const received: IReceived[] = [];
  const answers = new Map<string, { readonly status: number; readonly body: unknown }>();
  const runs: { readonly event: string; readonly data: unknown }[][] = [];
  const held = new Map<string, () => Promise<void>>();
  let closedStreams = 0;
  const server = createServer((request, response) => {
    const handle = async () => {
      const route = `${request.method} ${request.url}`;
      const body = await text(request);
      received.push({ route, headers: request.headers, body: body === '' ? undefined : JSON.parse(body) });
      const run = route === 'POST /runs/stream' ? runs.shift() : undefined;
      if (run) {
        response.writeHead(200, { 'Content-Type': 'text/event-stream' });
        for (const { event, data } of run) response.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
        response.end();
        return;
      }
      if (route.endsWith('/stream')) {
        response.writeHead(200, { 'Content-Type': 'text/event-stream' }).write('event: metadata\ndata: {}\n\n');
        // The run goes on until the browser leaves.
        response.on('close', () => closedStreams++);
        return;
      }
      await held.get(route)?.();
      const { status, body: answer } = answers.get(route) ?? { status: 200, body: { ok: true } };
      response.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(answer));
    };
    void handle();
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  return {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    received,
    answer: (route: string, body: unknown, status = 200) => answers.set(route, { status, body }),
    /** Like `answer`, but it comes only when the test calls `release`; `asked` ends when somebody waits for it. */
    hold: (route: string, body: unknown) => {
      let release = (): void => undefined;
      const released = new Promise<void>((resolve) => {
        release = resolve;
      });
      const asked = new Promise<void>((resolve) => {
        held.set(route, () => {
          resolve();
          return released;
        });
      });
      answers.set(route, { status: 200, body });
      return { asked, release };
    },
    /** The next run without a thread sends these events and ends; without one it goes on until somebody leaves. */
    run: (...events: { readonly event: string; readonly data: unknown }[]) => runs.push(events),
    closedStreams: () => closedStreams,
    reset: () => {
      received.length = 0;
      answers.clear();
      held.clear();
      runs.length = 0;
    },
    close: () => {
      server.closeAllConnections();
      server.close();
    },
  };
};
