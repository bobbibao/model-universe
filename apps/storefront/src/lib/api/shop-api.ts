import { createShopApi, type ShopApi } from '@mu/api-client';
import { getStorefrontEnv } from '../shop/env';

/** A busy server can take a few seconds; giving up sooner would turn live pages into errors. */
const TIMEOUT_MS = 8000;

/** For pages rendered on the server: always today's prices and stock, and never the cookies of a visitor. */
export const publicShopApi = (): ShopApi =>
  createShopApi({
    baseUrl: getStorefrontEnv().apiUrl,
    fetch: (request) => fetch(request, { cache: 'no-store', signal: AbortSignal.timeout(TIMEOUT_MS) }),
  });

interface IApiAnswer<TBody> {
  readonly data?: TBody | undefined;
  readonly response: Response;
}

/** A failure of the API is an error the visitor can retry, never an empty shop or a missing page. */
export const bodyOf = <TBody>({ data, response }: IApiAnswer<TBody>): TBody => {
  if (data === undefined) throw new Error(`The shop API answered ${String(response.status)}.`);
  return data;
};
