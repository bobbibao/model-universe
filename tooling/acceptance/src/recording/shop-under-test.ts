import { setTimeout } from 'node:timers/promises';
import { isDeepStrictEqual } from 'node:util';
import { ACCOUNTS } from '../shop/environment.ts';
import { ApiClient, type IRequestOptions, type Method } from './api-client.ts';
import { type ApiResponse } from './api-response.ts';
import { normalize } from './normalize.ts';
import { type Server } from './options.ts';
import { settleTies } from './settle-ties.ts';
import { type IStep } from './step.interface.ts';

export type Visitor = 'guest' | 'customer' | 'stranger' | 'staff' | 'admin' | 'finance' | 'newcomer';

/** Visitors who already have an account when the shop opens. */
export type Account = Exclude<Visitor, 'guest' | 'newcomer'>;

/** Stands for the last answer written out, so a page that several visitors see is recorded once. */
const SAME_ANSWER = '<same as above>';

/** The steps with every answer written out. */
export const inFull = (steps: readonly IStep[]): IStep[] => {
  let last: unknown;
  return steps.map((step) => {
    if (step.response !== SAME_ANSWER) last = step.response;
    return { ...step, response: last };
  });
};

export interface IShopTarget {
  readonly baseUrl: string;
  /** Which API the server has: today's shop, or the new server. */
  readonly server: Server;
  /** The local stand-in for payOS and mail that the shop was started with (`src/shop/outside-world.ts`). */
  readonly outsideUrl: string;
  /** When the shop's data was seeded, on the shop's clock. */
  readonly startedAt: Date;
}

/** Requests that open a payment QR. */
const OPENS_QR = /\/checkout\/sessions$|\/payment-link$/;
const QR_GAP_MS = 1100;

/** Answers carry these besides their body: caching decides what a proxy may keep, cookies who is signed in. */
const headersOf = (response: ApiResponse): Record<string, string> => {
  const kept: Record<string, string> = {};
  for (const name of ['cache-control', 'content-disposition', 'content-type', 'location']) {
    const value = response.headers.get(name);
    if (value !== null) kept[name] = value;
  }
  const cookies = response.headers
    .getSetCookie()
    .map((cookie) => cookie.replace(/=[^;]+/, '=…').replace(/; (Expires|Max-Age)=[^;]+/g, ''));
  return cookies.length > 0 ? { ...kept, 'set-cookie': cookies.join(', ') } : kept;
};

/** Sends the requests of a scenario as different visitors and writes down every answer. */
export class ShopUnderTest {
  readonly steps: IStep[] = [];
  private readonly target: IShopTarget;
  private readonly clients = new Map<Visitor, ApiClient>();
  private readonly began = Date.now();
  private lastQrAt = 0;

  constructor(target: IShopTarget) {
    this.target = target;
  }

  /** The time on the shop's clock. */
  now(): Date {
    return new Date(this.target.startedAt.getTime() + Date.now() - this.began);
  }

  async signIn(...visitors: Account[]): Promise<void> {
    for (const visitor of visitors) {
      const client = new ApiClient(this.target.baseUrl, this.target.server);
      const { status } = await client.request('POST', '/api/auth/login', { body: ACCOUNTS[visitor] });
      if (status !== 200) throw new Error(`${visitor} cannot sign in (${status}).`);
      this.clients.set(visitor, client);
    }
  }

  get(as: Visitor, path: string, options?: IRequestOptions): Promise<ApiResponse> {
    return this.send(as, 'GET', path, options);
  }

  post(as: Visitor, path: string, body?: unknown, options?: IRequestOptions): Promise<ApiResponse> {
    return this.send(as, 'POST', path, { ...options, body });
  }

  put(as: Visitor, path: string, body?: unknown): Promise<ApiResponse> {
    return this.send(as, 'PUT', path, { body });
  }

  async send(as: Visitor, method: Method, path: string, options: IRequestOptions = {}): Promise<ApiResponse> {
    if (method === 'POST' && OPENS_QR.test(path)) await this.waitForNextQr();
    const response = await this.quietly(as, method, path, options);
    const clean = (value: unknown) =>
      normalize(value, { baseUrl: this.target.baseUrl, startedAt: this.target.startedAt, now: this.now() });
    const previous = this.steps.findLast((step) => step.response !== SAME_ANSWER)?.response;
    const answer = clean(settleTies(response.body, path)) ?? null;
    this.steps.push({
      request: `${as} ${method} ${String(clean(path))}`,
      ...(options.body === undefined || options.body instanceof FormData ? {} : { body: clean(options.body) }),
      status: response.status,
      headers: clean(headersOf(response)) as Record<string, string>,
      response: previous !== undefined && isDeepStrictEqual(answer, previous) ? SAME_ANSWER : answer,
    });
    return response;
  }

  /** Payment codes hold the time in seconds: one code a second keeps every recording the same. */
  private async waitForNextQr(): Promise<void> {
    await setTimeout(Math.max(0, this.lastQrAt + QR_GAP_MS - Date.now()));
    this.lastQrAt = Date.now();
  }

  /** A request that only prepares the next ones, such as a lookup; it is not part of the recording. */
  quietly(as: Visitor, method: Method, path: string, options: IRequestOptions = {}): Promise<ApiResponse> {
    const client = this.clients.get(as) ?? new ApiClient(this.target.baseUrl, this.target.server);
    this.clients.set(as, client);
    return client.request(method, path, options);
  }

  /** The id of a product by its stock number: the one name that both shops share. */
  async productId(sku: string): Promise<number> {
    const found = await this.quietly('admin', 'GET', `/api/admin/products?q=${encodeURIComponent(sku)}&per_page=50`);
    const product = found.list('items').find((candidate) => candidate.sku === sku);
    if (typeof product?.id !== 'number') throw new Error(`No product ${sku}.`);
    return product.id;
  }

  /** Repeats a read until the shop has finished work it does after answering, such as booking a waybill. */
  async until(as: Visitor, path: string, isDone: (response: ApiResponse) => boolean): Promise<ApiResponse> {
    for (let attempt = 0; attempt < 50; attempt++) {
      if (isDone(await this.quietly(as, 'GET', path))) return this.get(as, path);
      await setTimeout(100);
    }
    throw new Error(`${path} did not reach the expected state.`);
  }

  /** Uploads a private photo or video, as the forms do before they are sent. */
  async upload(as: Visitor, purpose: string, file: File): Promise<number> {
    const form = new FormData();
    form.set('purpose', purpose);
    form.set('file', file);
    return (await this.post(as, '/api/evidence', form)).number('id');
  }

  /** The text of the newest mail the shop sent to an address. */
  async lastMailTo(address: string): Promise<string> {
    const answer = await fetch(`${this.target.outsideUrl}/mail?to=${encodeURIComponent(address)}`);
    const mail = ((await answer.json()) as { text: string }[]).at(-1);
    if (!mail) throw new Error(`No mail to ${address}.`);
    return mail.text;
  }

  /** A customer pays the QR with this memo, and payOS tells the shop. */
  async payQr(memo: string, amountVnd?: number): Promise<ApiResponse> {
    const paid = await fetch(`${this.target.outsideUrl}/pay`, {
      method: 'POST',
      body: JSON.stringify({ memo, amountVnd }),
    });
    if (!paid.ok) throw new Error(await paid.text());
    return this.post('guest', '/api/payments/payos/webhook', await paid.json());
  }
}
