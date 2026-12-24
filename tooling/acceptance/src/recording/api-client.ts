import { ApiResponse } from './api-response.ts';
import { newServerRequest } from './new-server-requests.ts';
import { type Server } from './options.ts';

export type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export interface IRequestOptions {
  readonly body?: unknown;
  readonly headers?: Readonly<Record<string, string>>;
  /** The order of a waybill: the new server has it in the path. */
  readonly orderId?: number;
  /** The code of a coupon: the new server simulates by code. */
  readonly couponCode?: string;
}

export interface ICookie {
  readonly name: string;
  readonly value: string;
}

/** One visitor of the shop: keeps the cookies of its own session. */
export class ApiClient {
  private readonly baseUrl: string;
  private readonly server: Server;
  private readonly cookies: Map<string, string>;

  constructor(baseUrl: string, server: Server, cookies: readonly ICookie[] = []) {
    this.baseUrl = baseUrl.replace(/\/$/, '');
    this.server = server;
    this.cookies = new Map(cookies.map(({ name, value }) => [name, value]));
  }

  /** For a browser or another process that goes on with this session. */
  listCookies(): ICookie[] {
    return [...this.cookies].map(([name, value]) => ({ name, value }));
  }

  async request(method: Method, path: string, options: IRequestOptions = {}): Promise<ApiResponse> {
    const request = this.server === 'new' ? newServerRequest(method, path, options) : { method, path, ...options };
    const { body, headers } = request;
    const isForm = body instanceof FormData;
    const response = await fetch(`${this.baseUrl}${request.path}`, {
      method: request.method,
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
