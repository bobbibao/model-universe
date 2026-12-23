import { ApiResponse } from './api-response.ts';
import { newServerPath } from './new-server.ts';
import { type Server } from './options.ts';

export type Method = 'GET' | 'POST' | 'PUT' | 'DELETE';

export interface IRequestOptions {
  readonly body?: unknown;
  readonly headers?: Readonly<Record<string, string>>;
}

/** One visitor of the shop: keeps the cookies of its own session. */
export class ApiClient {
  private readonly baseUrl: string;
  private readonly server: Server;
  private readonly cookies = new Map<string, string>();

  constructor(baseUrl: string, server: Server) {
    this.baseUrl = baseUrl.replace(/\/$/, '');
    this.server = server;
  }

  async request(method: Method, path: string, { body, headers }: IRequestOptions = {}): Promise<ApiResponse> {
    const isForm = body instanceof FormData;
    const target = this.server === 'new' ? newServerPath(method, path) : path;
    const response = await fetch(`${this.baseUrl}${target}`, {
      method,
      redirect: 'manual',
      headers: {
        ...(body === undefined || isForm ? {} : { 'Content-Type': 'application/json' }),
        Cookie: [...this.cookies].map(([name, value]) => `${name}=${value}`).join('; '),
        ...headers,
      },
      ...(body === undefined ? {} : { body: isForm ? body : JSON.stringify(body) }),
    });
    for (const cookie of response.headers.getSetCookie()) {
      const [, name = '', value = ''] = /^([^=]+)=([^;]*)/.exec(cookie) ?? [];
      if (value === '') this.cookies.delete(name);
      else this.cookies.set(name, value);
    }
    return new ApiResponse(response.status, response.headers, await this.read(response));
  }

  private async read(response: Response): Promise<unknown> {
    const type = response.headers.get('content-type') ?? '';
    if (type.includes('application/json')) return response.json();
    if (/^(text|application\/x-ndjson)/.test(type)) return response.text();
    const bytes = await response.arrayBuffer();
    return bytes.byteLength === 0 ? undefined : { binary: type };
  }
}
