import { createServer, type IncomingMessage, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { json } from 'node:stream/consumers';

export interface ISuperAiCall {
  readonly method: string;
  readonly path: string;
  readonly token: string | undefined;
  readonly body: Readonly<Record<string, unknown>> | null;
}

type Answer = (call: ISuperAiCall) => { readonly status?: number; readonly body: unknown };

/** What SuperAI answers when it accepts a request. */
export const accepted = (data: unknown) => ({ body: { error: false, message: '', data } });
/** SuperAI refuses with HTTP 200. */
export const refused = (message: string) => ({ body: { error: true, message, data: null } });

/** SuperAI over HTTP: keeps every call and answers as the test wants, by `GET /path` without its query. */
export class SuperAiServer {
  readonly calls: ISuperAiCall[] = [];
  readonly answers = new Map<string, Answer>();
  baseUrl = '';
  private readonly server: Server = createServer((request, response) => {
    void this.answer(request).then(({ status = 200, body }) => {
      response.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(body));
    });
  });

  async start(): Promise<this> {
    await new Promise<void>((resolve) => this.server.listen(0, '127.0.0.1', resolve));
    this.baseUrl = `http://127.0.0.1:${(this.server.address() as AddressInfo).port}`;
    return this;
  }

  async stop(): Promise<void> {
    await new Promise((resolve) => this.server.close(resolve));
  }

  private async answer(request: IncomingMessage): Promise<ReturnType<Answer>> {
    const method = request.method ?? '';
    const path = (request.url ?? '').replace('/v1/platform', '');
    const token = request.headers.token as string | undefined;
    const body = method === 'POST' ? ((await json(request)) as Record<string, unknown>) : null;
    const call = { method, path, token, body };
    this.calls.push(call);
    const answer = this.answers.get(`${method} ${path.split('?')[0]}`);
    return answer ? answer(call) : { status: 404, body: { error: true, message: 'Unknown path.', data: null } };
  }
}
