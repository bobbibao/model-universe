import { createShopApi } from '@mu/api-client';

/** The API on the host of this page, with the session cookie of the admin site. */
export const shopApi = createShopApi({
  baseUrl: globalThis.location.origin,
  credentials: 'same-origin',
  fetch: (request) => globalThis.fetch(request),
});
