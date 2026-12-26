import { PlatformError } from '../domain/shared/platform.error.js';

const TIMEOUT_MS = 30_000;
const TOO_MANY_REQUESTS = 429;

interface IRequest {
  readonly method?: 'GET' | 'POST' | 'DELETE';
  readonly query?: Readonly<Record<string, string>>;
  readonly body?: object;
}

interface IFailure {
  readonly message?: string | undefined;
  /** The platform says that the same request can work later. */
  readonly isTransient?: boolean;
}

interface IJsonHttpOptions {
  /** For messages. */
  readonly platform: string;
  readonly baseUrl: string;
  readonly headers: () => Promise<Readonly<Record<string, string>>>;
  /** What an answer other than 2xx says. */
  readonly explain: (answer: unknown) => IFailure;
}

/** Sends JSON to a platform. A call is never repeated here: it could create or pay for something twice. */
export class JsonHttpClient {
  constructor(private readonly options: IJsonHttpOptions) {}

  async send(path: string, { method = 'GET', query = {}, body }: IRequest = {}): Promise<unknown> {
    const { platform, baseUrl, headers, explain } = this.options;
    const url = new URL(baseUrl + path);
    for (const [name, value] of Object.entries(query)) url.searchParams.set(name, value);
    let response: Response;
    let answer: unknown;
    try {
      response = await fetch(url, {
        method,
        headers: { ...(await headers()), ...(body && { 'Content-Type': 'application/json' }) },
        ...(body && { body: JSON.stringify(body) }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      answer = await readJson(response);
    } catch (error) {
      if (error instanceof PlatformError) throw error;
      throw new PlatformError(platform, 'no answer.', { isRefused: false, isRetryable: true, cause: error });
    }
    if (response.ok) return answer;
    const { message, isTransient = false } = explain(answer);
    const isRefused = response.status < 500;
    throw new PlatformError(platform, message ?? `HTTP ${response.status}`, {
      isRefused,
      isRetryable: !isRefused || isTransient || response.status === TOO_MANY_REQUESTS,
    });
  }
}

const readJson = async (response: Response): Promise<unknown> => {
  const text = await response.text();
  try {
    return JSON.parse(text) as unknown;
  } catch {
    // Proxies and gateways answer with a page of their own.
    return text;
  }
};
