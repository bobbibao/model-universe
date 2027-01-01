import createClient, { type Client, type ClientOptions } from 'openapi-fetch';
import type { paths } from './shop-api.js';

export type ShopApi = Client<paths>;

export interface IShopApiOptions extends Pick<ClientOptions, 'fetch' | 'headers' | 'credentials'> {
  /** The origin of the API, such as `https://modeluniverse.vn`, or `''` for the page's own origin. */
  readonly baseUrl: string;
}

/** Calls resolve to `{ data, error, response }`; `error` is the typed `{ error, code, reason?, retryable? }` body. */
export const createShopApi = (options: IShopApiOptions): ShopApi => createClient<paths>(options);
