import { createShopApi, type components, type ShopApi } from '@mu/api-client';

type ApiError = components['schemas']['ApiError'];

const NO_CONTENT = 204;
const UNAUTHORIZED = 401;
const NOT_FOUND = 404;
const CONFLICT = 409;
const TOO_MANY_REQUESTS = 429;
const SECONDS_PER_MINUTE = 60;
/** Matches the server-side API timeout so slow browser calls fail cleanly and can be retried. */
const TIMEOUT_MS = 8000;

/** The shop did not answer in time; `useRefusalText` words it for the visitor. */
export class ApiTimeoutError extends Error {
  constructor() {
    super('The shop API took too long to answer.');
    this.name = 'ApiTimeoutError';
  }
}

const abortErrorOf = (signal: AbortSignal): Error => {
  const reason: unknown = signal.reason;
  if (reason instanceof Error || reason instanceof DOMException) return reason;
  return new DOMException('The request was aborted.', 'AbortError');
};

const hasNoBody = (request: Request, response: Response): boolean => {
  if (response.status === NO_CONTENT || request.method === 'HEAD') return true;
  const contentLength = response.headers.get('Content-Length');
  const transferEncoding = response.headers.get('Transfer-Encoding');
  return contentLength === '0' && !transferEncoding?.includes('chunked');
};

const boundBodyMethod =
  <TResult>(read: () => Promise<TResult>, signal: AbortSignal, aborted: Promise<never>, cleanup: () => void) =>
  async (): Promise<TResult> => {
    const reading = read();
    void reading.catch(() => undefined);
    try {
      return await Promise.race([reading, aborted]);
    } catch (error) {
      if (signal.aborted) throw abortErrorOf(signal);
      throw error;
    } finally {
      cleanup();
    }
  };

const boundBody = (response: Response, signal: AbortSignal, aborted: Promise<never>, cleanup: () => void): Response => {
  Object.defineProperties(response, {
    text: { configurable: true, value: boundBodyMethod(response.text.bind(response), signal, aborted, cleanup) },
    json: { configurable: true, value: boundBodyMethod(response.json.bind(response), signal, aborted, cleanup) },
    blob: { configurable: true, value: boundBodyMethod(response.blob.bind(response), signal, aborted, cleanup) },
    arrayBuffer: {
      configurable: true,
      value: boundBodyMethod(response.arrayBuffer.bind(response), signal, aborted, cleanup),
    },
    formData: {
      configurable: true,
      value: boundBodyMethod(response.formData.bind(response), signal, aborted, cleanup),
    },
  });
  return response;
};

const createTimedFetch =
  (streamedRequests: WeakSet<Request>) =>
  async (request: Request): Promise<Response> => {
    const callerSignal = request.signal;
    if (callerSignal.aborted) throw abortErrorOf(callerSignal);

    const controller = new AbortController();
    const onCallerAbort = (): void => {
      controller.abort(callerSignal.reason);
    };
    callerSignal.addEventListener('abort', onCallerAbort, { once: true });

    let onAbort: (() => void) | undefined;
    const aborted = new Promise<never>((_, reject) => {
      onAbort = (): void => {
        reject(abortErrorOf(controller.signal));
      };
      controller.signal.addEventListener('abort', onAbort, { once: true });
    });
    void aborted.catch(() => undefined);

    let timer: ReturnType<typeof setTimeout> | undefined;
    const stopTimer = (): void => {
      clearTimeout(timer);
      timer = undefined;
    };
    const cleanup = (): void => {
      stopTimer();
      callerSignal.removeEventListener('abort', onCallerAbort);
      if (onAbort) controller.signal.removeEventListener('abort', onAbort);
    };

    timer = setTimeout(() => {
      controller.abort(new ApiTimeoutError());
    }, TIMEOUT_MS);

    const pending = globalThis.fetch(request, { signal: controller.signal });
    void pending.catch(() => undefined);

    let response: Response;
    try {
      response = await Promise.race([pending, aborted]);
    } catch (error) {
      cleanup();
      if (controller.signal.aborted) throw abortErrorOf(controller.signal);
      throw error;
    }

    if (streamedRequests.has(request) && response.ok) {
      // Streamed answers (such as the assistant) have their own lifetime; drop the 8s timeout once headers arrive.
      stopTimer();
      if (onAbort) controller.signal.removeEventListener('abort', onAbort);
      return response;
    }
    if (hasNoBody(request, response)) {
      cleanup();
      return response;
    }
    return boundBody(response, controller.signal, aborted, cleanup);
  };

/** For the browser: the API on the host of this page, with the session cookie of the visitor. */
export const visitorApi = (): ShopApi => {
  const streamedRequests = new WeakSet<Request>();
  const api = createShopApi({
    baseUrl: globalThis.location.origin,
    credentials: 'same-origin',
    fetch: createTimedFetch(streamedRequests),
  });
  api.use({
    onRequest({ request, options }) {
      if (options.parseAs === 'stream') streamedRequests.add(request);
    },
  });
  return api;
};

/** A refusal of the server; `useRefusalText` words it for the visitor. */
export class ApiProblem extends Error {
  readonly reason: string | undefined;
  readonly isSignedOut: boolean;
  readonly isNotFound: boolean;
  readonly isConflict: boolean;
  readonly isTooManyRequests: boolean;
  readonly retryAfterMinutes: number;

  constructor(response: Response, error: ApiError | undefined) {
    super(error?.error ?? `The shop API answered ${String(response.status)}.`);
    this.name = 'ApiProblem';
    this.reason = error?.reason;
    this.isSignedOut = response.status === UNAUTHORIZED;
    this.isNotFound = response.status === NOT_FOUND;
    this.isConflict = response.status === CONFLICT;
    this.isTooManyRequests = response.status === TOO_MANY_REQUESTS;
    const retrySeconds = Number(response.headers.get('Retry-After'));
    this.retryAfterMinutes =
      Number.isFinite(retrySeconds) && retrySeconds > 0 ? Math.ceil(retrySeconds / SECONDS_PER_MINUTE) : 0;
  }
}

interface IApiAnswer<TBody> {
  readonly data?: TBody | undefined;
  readonly error?: ApiError | undefined;
  readonly response: Response;
}

/** The body of an answer, `undefined` where the API sends none; a refusal is thrown as an `ApiProblem`. */
export const answerOf = async <TBody>(call: Promise<IApiAnswer<TBody>>): Promise<TBody> => {
  const { data, error, response } = await call;
  if (!response.ok) throw new ApiProblem(response, error);
  return data as TBody;
};
