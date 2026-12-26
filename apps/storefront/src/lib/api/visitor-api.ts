import { createShopApi, type components, type ShopApi } from '@mu/api-client';

type ApiError = components['schemas']['ApiError'];

const UNAUTHORIZED = 401;
const NOT_FOUND = 404;
const SECONDS_PER_MINUTE = 60;

/** For the browser: the API on the host of this page, with the session cookie of the visitor. */
export const visitorApi = (): ShopApi =>
  createShopApi({
    baseUrl: globalThis.location.origin,
    credentials: 'same-origin',
    fetch: (request) => globalThis.fetch(request),
  });

/** A refusal of the server; `useRefusalText` words it for the visitor. */
export class ApiProblem extends Error {
  readonly reason: string | undefined;
  readonly isSignedOut: boolean;
  readonly isNotFound: boolean;
  readonly retryAfterMinutes: number;

  constructor(response: Response, error: ApiError | undefined) {
    super(error?.error ?? `The shop API answered ${String(response.status)}.`);
    this.name = 'ApiProblem';
    this.reason = error?.reason;
    this.isSignedOut = response.status === UNAUTHORIZED;
    this.isNotFound = response.status === NOT_FOUND;
    this.retryAfterMinutes = Math.ceil(Number(response.headers.get('Retry-After') ?? 0) / SECONDS_PER_MINUTE);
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
